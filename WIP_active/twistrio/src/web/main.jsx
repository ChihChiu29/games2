import React from 'react';
import { createRoot } from 'react-dom/client';
import App from '../App.jsx';
import '../styles/papercraft.css';
import { LayoutEditorRoot } from '../../../../portlibs/react-layout-editor/index.js';
import layoutConfig from '../config/layout.json';

createRoot(document.getElementById('root')).render(
  <LayoutEditorRoot initialLayout={layoutConfig}>
    <App />
  </LayoutEditorRoot>
);
