import React from 'react';
import {Circle, Path} from 'react-native-svg';
import type {SharedValue} from 'react-native-reanimated';
import type {AnimatedTabIconName} from './AnimatedTabIcon';

export const FilledTabIcon = ({
  name,
  color,
}: {
  name: AnimatedTabIconName;
  color: string;
}) => {
  switch (name) {
    case 'home':
      return (
        <Path
          fill={color}
          fillRule="evenodd"
          clipRule="evenodd"
          d="M12 2.8c1.1 0 2.15.38 3 1.07l4.75 3.95A3 3 0 0 1 20.8 10.1V18a3.2 3.2 0 0 1-3.2 3.2H6.4A3.2 3.2 0 0 1 3.2 18v-7.9a3 3 0 0 1 1.05-2.28L9 3.87A4.7 4.7 0 0 1 12 2.8Zm-2.6 16.4v-4.7a2.6 2.6 0 1 1 5.2 0v4.7H9.4Z"
        />
      );
    case 'search':
      return (
        <Path
          fill={color}
          fillRule="evenodd"
          clipRule="evenodd"
          d="M10.5 2.8a7.7 7.7 0 1 0 4.66 13.83l4.02 4.02a1.25 1.25 0 0 0 1.77-1.77l-4.02-4.02A7.7 7.7 0 0 0 10.5 2.8Zm0 2.3a5.4 5.4 0 1 1 0 10.8 5.4 5.4 0 0 1 0-10.8Zm0 2.35a.9.9 0 0 1 .9.9v1.15h1.15a.9.9 0 1 1 0 1.8H11.4v1.15a.9.9 0 1 1-1.8 0V11.3H8.45a.9.9 0 1 1 0-1.8H9.6V8.35a.9.9 0 0 1 .9-.9Z"
        />
      );
    case 'watchlist':
      return (
        <>
          <Path
            fill={color}
            d="M7.6 2.6h8.8a2.3 2.3 0 0 1 2.3 2.3v1.1a.9.9 0 0 1-1.8 0V4.9a.5.5 0 0 0-.5-.5H7.6a.5.5 0 0 0-.5.5v1.1a.9.9 0 0 1-1.8 0V4.9a2.3 2.3 0 0 1 2.3-2.3Z"
          />
          <Path
            fill={color}
            d="M7.5 6.8h9a2.4 2.4 0 0 1 2.4 2.4v10.65a1.25 1.25 0 0 1-1.88 1.08L12 18.02l-5.02 2.91A1.25 1.25 0 0 1 5.1 19.85V9.2a2.4 2.4 0 0 1 2.4-2.4Z"
          />
        </>
      );
    case 'download':
      return (
        <>
          <Path
            fill={color}
            d="M12 2.4a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4Zm0 5.3a1.2 1.2 0 0 1 1.2 1.2v4.3l1.75-1.7a1.2 1.2 0 1 1 1.68 1.72l-3.8 3.68a1.2 1.2 0 0 1-1.66 0l-3.8-3.68a1.2 1.2 0 1 1 1.68-1.72l1.75 1.7V8.9A1.2 1.2 0 0 1 12 7.7Z"
          />
          <Path
            fill={color}
            d="M3.4 16.9a1.2 1.2 0 0 1 2.4 0c0 .95.78 1.72 1.72 1.72h8.96c.95 0 1.72-.77 1.72-1.72a1.2 1.2 0 0 1 2.4 0 4.12 4.12 0 0 1-4.12 4.12H7.52A4.12 4.12 0 0 1 3.4 16.9Z"
          />
        </>
      );
    case 'settings':
      return (
        <Path
          fill={color}
          fillRule="evenodd"
          clipRule="evenodd"
          d="M9.05 3.1a2 2 0 0 1 1.4-.58h3.1a2 2 0 0 1 1.4.58l4.95 4.95a2 2 0 0 1 .58 1.4v3.1a2 2 0 0 1-.58 1.4l-4.95 4.95a2 2 0 0 1-1.4.58h-3.1a2 2 0 0 1-1.4-.58L4.1 13.95a2 2 0 0 1-.58-1.4v-3.1a2 2 0 0 1 .58-1.4L9.05 3.1ZM12 7.6a3.4 3.4 0 1 0 0 6.8 3.4 3.4 0 0 0 0-6.8Zm0 2a1.4 1.4 0 1 1 0 2.8 1.4 1.4 0 0 1 0-2.8Z"
        />
      );
  }
};

const StrokePath = ({
  d,
  color,
  strokeWidth = 1.9,
}: {
  d: string;
  color: string;
  strokeWidth?: number;
}) => (
  <Path
    d={d}
    fill="none"
    stroke={color}
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
  />
);

const StrokeCircle = ({
  color,
  cx,
  cy,
  r,
  strokeWidth = 1.9,
}: {
  color: string;
  cx: number;
  cy: number;
  r: number;
  strokeWidth?: number;
}) => (
  <Circle
    cx={cx}
    cy={cy}
    r={r}
    fill="none"
    stroke={color}
    strokeWidth={strokeWidth}
  />
);

export const OutlineTabIcon = ({
  name,
  color,
}: {
  name: AnimatedTabIconName;
  color: string;
  progress?: SharedValue<number>;
}) => {
  switch (name) {
    case 'home':
      return (
        <>
          <StrokePath
            color={color}
            d="M4.2 10.6C4.2 8.4 7.7 4.4 12 3.5c4.3.9 7.8 4.9 7.8 7.1v7.6a2.3 2.3 0 0 1-2.3 2.3h-11a2.3 2.3 0 0 1-2.3-2.3v-7.6Z"
          />
          <StrokePath
            color={color}
            d="M9.4 20.5v-4.9a2.6 2.6 0 1 1 5.2 0v4.9"
          />
        </>
      );
    case 'search':
      return (
        <>
          <StrokeCircle
            color={color}
            cx={10.5}
            cy={10.5}
            r={6.4}
          />
          <StrokePath
            color={color}
            d="M10.5 8.2v4.6M8.2 10.5h4.6"
          />
          <StrokePath
            color={color}
            d="m15.2 15.2 4.6 4.6"
          />
        </>
      );
    case 'watchlist':
      return (
        <>
          <StrokePath
            color={color}
            d="M6.4 5.5V4.8a1.6 1.6 0 0 1 1.6-1.6h8a1.6 1.6 0 0 1 1.6 1.6v.7"
          />
          <StrokePath
            color={color}
            d="M7.6 7h8.8a2 2 0 0 1 2 2v11.2L12 16.8l-6.4 3.4V9a2 2 0 0 1 2-2Z"
          />
        </>
      );
    case 'download':
      return (
        <>
          <StrokeCircle
            color={color}
            cx={12}
            cy={4.6}
            r={1.7}
          />
          <StrokePath
            color={color}
            d="M12 7.8v7.6"
          />
          <StrokePath
            color={color}
            d="m8.2 11.8 3.8 3.6 3.8-3.6"
          />
          <StrokePath
            color={color}
            d="M4.6 16.8A3 3 0 0 0 7.6 19.8h8.8a3 3 0 0 0 3-3"
          />
        </>
      );
    case 'settings':
      return (
        <>
          <StrokePath
            color={color}
            d="M9.3 3.4h5.4l4.7 4.7v5.4l-4.7 4.7H9.3l-4.7-4.7V8.1l4.7-4.7Z"
          />
          <StrokeCircle
            color={color}
            cx={12}
            cy={10.8}
            r={2.9}
          />
        </>
      );
  }
};
