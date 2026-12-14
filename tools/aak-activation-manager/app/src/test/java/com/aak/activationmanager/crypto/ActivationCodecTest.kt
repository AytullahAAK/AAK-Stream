package com.aak.activationmanager.crypto

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertThrows
import org.junit.Test
import java.security.KeyPairGenerator
import java.security.spec.ECGenParameterSpec

class ActivationCodecTest {

    companion object {
        // Ephemeral throwaway EC P-256 test vector generated via Node.js crypto matching tools/activation-cli/index.mjs.
        // Strictly test-only; never included in app/src/main or production APK.
        private const val TEST_PUBLIC_SPKI_B64 =
            "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEBNug4m/1rAZkMvExjirqltsp9d8UcBgG7Qr/xN+Gqd+9cXWLhNsLm3XvxCAlMDpmNfVzyxGe5ZdtQDqL3Ptaog=="

        private const val TEST_PRIVATE_PEM =
            "-----BEGIN PRIVATE KEY-----\n" +
                "MIGHAgEAMBMGByqGSM49AgEGCCqGSM49AwEHBG0wawIBAQQgwMvY5aiBeRVPSmf+\n" +
                "OJnYlOYrE6BEWys7MeP/wh4Pi+ehRANCAAQE26Dib/WsBmQy8TGOKuqW2yn13xRw\n" +
                "GAbtCv/E34ap371xdYuE2wubde/EICUwOmY19XPLEZ7ll21AOovc+1qi\n" +
                "-----END PRIVATE KEY-----\n"

        private const val CLI_REQUEST_CODE = "AAKR-040J-6HB7-H6NW-VVR0-24H3-6H2N-CSVG-307R"
        private const val CLI_ACTIVATION_CODE =
            "AAKA-040G-2K65-NSFR-V93R-VFWP-M9MT-W1TV-1QJ6-2002-T1PA-A3X9-DJGR-MMQG-X4JV-2DB0-DWYT-D8ED-8TVY-RYAY-1QAH-CAZM-BTCF-E33A-6KGH-N4RG-MMVG-NQQ7-YHV2"
        private const val CLI_DEV_HASH_HEX = "0123456789abcdef0011223344556677"
        private const val CLI_NOW_MS = 1795910400000L
        private const val CLI_ISSUED_DAYS = 332
    }

    @Test
    fun parsesCliRequestCodeExactly() {
        val parsed = ActivationCodec.parseRequestCode(CLI_REQUEST_CODE)
        assertEquals(CLI_REQUEST_CODE, parsed.canonicalRequestCode)
        assertEquals(CLI_DEV_HASH_HEX, parsed.deviceHashHex)
        assertEquals(1, parsed.flags)
    }

    @Test
    fun extractsRequestCodeFromChatMessageWithCrockfordAliases() {
        val messyChat = """
            Assalamu Alaikum bhai, eta amar activation request:
            aakr-o4oj-6hb7-h6nw-vvr0-24h3-6h2n-csvg-3o7r
            Please check!
        """.trimIndent()

        val parsed = ActivationCodec.parseRequestCode(messyChat)
        assertEquals(CLI_REQUEST_CODE, parsed.canonicalRequestCode)
        assertEquals(CLI_DEV_HASH_HEX, parsed.deviceHashHex)
    }

    @Test
    fun verifiesCliGeneratedActivationCodeByteForByte() {
        val parsed = ActivationCodec.parseRequestCode(CLI_REQUEST_CODE)
        val verified = ActivationCodec.verifyActivationCode(
            activationCode = CLI_ACTIVATION_CODE,
            deviceHash16 = parsed.deviceHash16,
            publicKeySpkiBase64 = TEST_PUBLIC_SPKI_B64
        )
        assertEquals(1, verified.formatVersion)
        assertEquals(1, verified.tierFlags)
        assertEquals(CLI_ISSUED_DAYS, verified.issuedDays)
    }

    @Test
    fun signsRequestCodeAndMatchesVerifierExpectations() {
        val pkcs8 = ActivationCodec.parseAndValidatePkcs8PrivateKey(
            pemText = TEST_PRIVATE_PEM,
            expectedPublicKeySpkiBase64 = TEST_PUBLIC_SPKI_B64
        )
        val privKey = ActivationCodec.loadPrivateKeyFromPkcs8Bytes(pkcs8)

        val generated = ActivationCodec.signRequestCode(
            requestInput = CLI_REQUEST_CODE,
            privateKey = privKey,
            nowEpochMs = CLI_NOW_MS,
            expectedPublicKeySpkiBase64 = TEST_PUBLIC_SPKI_B64
        )

        assertEquals(CLI_REQUEST_CODE, generated.requestCode)
        assertEquals(CLI_DEV_HASH_HEX, generated.deviceHashHex)
        assertEquals(CLI_ISSUED_DAYS, generated.issuedDays)
        assertEquals("2026-11-29", generated.issuedDateIso)
        assert(generated.activationCode.startsWith("AAKA-"))

        val parsed = ActivationCodec.parseRequestCode(CLI_REQUEST_CODE)
        val verified = ActivationCodec.verifyActivationCode(
            activationCode = generated.activationCode,
            deviceHash16 = parsed.deviceHash16,
            publicKeySpkiBase64 = TEST_PUBLIC_SPKI_B64
        )
        assertNotNull(verified)
        assertEquals(CLI_ISSUED_DAYS, verified.issuedDays)
    }

    @Test
    fun rejectsWrongPrivateKeyDuringImportValidation() {
        val ex = assertThrows(SecurityException::class.java) {
            // Test private key does NOT match AAK Stream's embedded production public key
            ActivationCodec.parseAndValidatePkcs8PrivateKey(
                pemText = TEST_PRIVATE_PEM,
                expectedPublicKeySpkiBase64 = ActivationCodec.AAK_STREAM_PUBLIC_KEY_SPKI_BASE64
            )
        }
        assert(ex.message!!.contains("does not match"))
    }

    @Test
    fun rejectsCorruptedRequestChecksum() {
        val corrupted = CLI_REQUEST_CODE.dropLast(1) + if (CLI_REQUEST_CODE.last() == 'R') 'Q' else 'R'
        assertThrows(IllegalArgumentException::class.java) {
            ActivationCodec.parseRequestCode(corrupted)
        }
    }

    @Test
    fun roundTripsDerAndP1363AcrossEdgeCoordinatePadding() {
        val kpg = KeyPairGenerator.getInstance("EC").apply {
            initialize(ECGenParameterSpec("secp256r1"))
        }
        val kp = kpg.generateKeyPair()
        val msg = "padding-boundary-test".toByteArray()

        // Generate multiple signatures to exercise both 32-byte high-bit=1 (0x00 prefixed in DER) and shorter coordinates
        repeat(24) {
            val signer = java.security.Signature.getInstance("SHA256withECDSA").apply {
                initSign(kp.private)
                update(msg)
            }
            val der = signer.sign()
            val p1363 = ActivationCodec.derToP1363(der)
            assertEquals(64, p1363.size)

            val roundTripDer = ActivationCodec.p1363ToDer(p1363)
            val verifier = java.security.Signature.getInstance("SHA256withECDSA").apply {
                initVerify(kp.public)
                update(msg)
            }
            assert(verifier.verify(roundTripDer))
            assertArrayEquals(p1363, ActivationCodec.derToP1363(roundTripDer))
        }
    }
}
