import React from "react";

const PATHS = {
  live: "M12 12h.01M8.5 15.5a5 5 0 0 1 0-7M15.500 8.500a5 5 0 0 1 0 7M5.600 18.400a9 9 0 0 1 0-12.800M18.400 5.600a9 9 0 0 1 0 12.800",
  chat: "M21 12a8 8 0 0 1-8 8H4l2.500-3A8 8 0 1 1 21 12ZM8.500 12h.01M12.500 12h.01M16.500 12h.01",
  play: "M7 5v14l12-7Z",
  trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13",
  rocket: "M14 5c3-2 6-2 6-2s0 3-2 6l-5 6-4-4ZM9 11l-4 1 3-4h4M13 15l-1 4 4-3v-4M6 16l-2 4 4-2",
  magnet: "M6 4v9a6 6 0 0 0 12 0V4h-4v9a2 2 0 0 1-4 0V4ZM6 8h4M14 8h4",
  users: "M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7ZM3 20c0-3.500 2.500-6 6-6s6 2.500 6 6M16 5a3 3 0 0 1 0 6M17 14c2.500.500 4 3 4 6",
  logout: "M14 4H5v16h9M10 12h10M17 8l4 4-4 4",
  image: "M4 5h16v14H4ZM4 17l5-5 4 4 3-3 4 4M15.500 9.500h.01",
  video: "M3 6h12v12H3ZM15 10l6-3v10l-6-3Z",
  link: "M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1",
  globe: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18",
  text: "M5 6h14M12 6v13M9 19h6",
  up: "M12 6l7 11H5Z",
  down: "M12 18L5 7h14Z",
  eye: "M2 12s3.500-6 10-6 10 6 10 6-3.500 6-10 6S2 12 2 12ZM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z",
  eyeOff: "M3 3l18 18M10 6c7-1 12 6 12 6a17 17 0 0 1-3 3.500M6 8c-2.500 2-4 4-4 4s3.500 6 10 6c1.500 0 2.800-.300 4-.800",
  lock: "M6 11h12v9H6ZM8 11V8a4 4 0 0 1 8 0v3",
  unlock: "M6 11h12v9H6ZM8 11V8a4 4 0 0 1 7.500-2",
  close: "M6 6l12 12M18 6L6 18",
  copy: "M9 9h11v11H9ZM5 15H4V4h11v1",
  layers: "M12 3l9 5-9 5-9-5ZM3 13l9 5 9-5",
  shield: "M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6ZM9 12l2 2 4-4",
  info: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 11v5M12 8h.01",
} as const;

export type IconName = keyof typeof PATHS;

export const Icon: React.FC<{ name: IconName; size?: number }> = ({ name, size = 15 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.9}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    style={{ flexShrink: 0 }}
  >
    <path d={PATHS[name]} />
  </svg>
);
