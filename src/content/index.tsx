import React from 'react';
import { createRoot } from 'react-dom/client';
import contentCss from '../styles/content.css?inline';
import { PopoverApp } from './PopoverApp';
import { VideoOverlayApp } from './video/VideoOverlayApp';

function mountJoyDict() {
  const HOST_ID = 'joydict-extension-root';
  if (document.getElementById(HOST_ID)) return;

  const host = document.createElement('div');
  host.id = HOST_ID;
  host.style.position = 'fixed';
  host.style.inset = '0';
  host.style.zIndex = '2147483647';
  host.style.pointerEvents = 'none';

  const shadow = host.attachShadow({ mode: 'open' });

  const styleEl = document.createElement('style');
  styleEl.textContent = contentCss;
  shadow.appendChild(styleEl);

  const mountNode = document.createElement('div');
  shadow.appendChild(mountNode);

  const defaultParent = () => document.documentElement || document.body;
  defaultParent().appendChild(host);

  // Reparent host into fullscreenElement so dual subtitles, Popover, InsightsWindow,
  // and Fullscreen drawer remain visible on top of fullscreen HTML5 video players.
  const syncFullscreenHost = () => {
    const fsEl = document.fullscreenElement;
    const targetParent = fsEl ?? defaultParent();
    if (targetParent && host.parentElement !== targetParent) {
      targetParent.appendChild(host);
    }
  };
  document.addEventListener('fullscreenchange', syncFullscreenHost);

  createRoot(mountNode).render(
    <React.StrictMode>
      <VideoOverlayApp />
      <PopoverApp />
    </React.StrictMode>,
  );
}

mountJoyDict();
