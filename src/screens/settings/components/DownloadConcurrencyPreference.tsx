import React, {useState} from 'react';
import SettingsSection from '../../../components/ui/SettingsSection';
import SettingsSliderRow from '../../../components/ui/SettingsSliderRow';
import SettingsSwitchRow from '../../../components/ui/SettingsSwitchRow';
import {updateDownloadConcurrency} from '../../../lib/downloadManager';
import {
  MAX_DOWNLOAD_CONNECTIONS,
  MIN_DOWNLOAD_CONNECTIONS,
  settingsStorage,
} from '../../../lib/storage';

const MIN_CONCURRENCY = 1;
const MAX_CONCURRENCY = 5;

const DownloadConcurrencyPreference = ({
  primary: _primary,
}: {
  primary?: string;
}) => {
  const [concurrency, setConcurrency] = useState(
    settingsStorage.getDownloadConcurrency(),
  );
  const [connections, setConnections] = useState(
    settingsStorage.getDownloadConnections(),
  );
  const [autoServerFallback, setAutoServerFallback] = useState(() =>
    settingsStorage.isAutoDownloadServerFallbackEnabled(),
  );

  return (
    <SettingsSection title="Downloads">
      <SettingsSliderRow
        title="Concurrent Downloads"
        description="Extra downloads wait in the queue"
        value={concurrency}
        min={MIN_CONCURRENCY}
        max={MAX_CONCURRENCY}
        step={1}
        onValueChange={next => setConcurrency(next)}
        onValueChangeFinished={next => updateDownloadConcurrency(next)}
      />
      <SettingsSliderRow
        title="Connections per Download"
        description="Faster on servers that limit speed per connection. Applies to new and resumed downloads"
        value={connections}
        min={MIN_DOWNLOAD_CONNECTIONS}
        max={MAX_DOWNLOAD_CONNECTIONS}
        step={1}
        onValueChange={next => setConnections(next)}
        onValueChangeFinished={next =>
          settingsStorage.setDownloadConnections(next)
        }
      />
      <SettingsSwitchRow
        title="Automatically try next server"
        description="Try another compatible server if a download fails before 1%"
        value={autoServerFallback}
        divider={false}
        onValueChange={next => {
          settingsStorage.setAutoDownloadServerFallbackEnabled(next);
          setAutoServerFallback(next);
        }}
      />
    </SettingsSection>
  );
};

export default DownloadConcurrencyPreference;
