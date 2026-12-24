import React from 'react';
import { createRoot } from 'react-dom/client';
import TreasuryPage from '../src/pages/TreasuryPage.jsx';
import { defaultConfigs } from '../src/db.js';
import '../src/index.css';
createRoot(document.getElementById('root')).render(<TreasuryPage fields={defaultConfigs.tesouraria}/>);
