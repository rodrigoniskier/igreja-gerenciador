// Apenas fixture de teste, nunca usada como entrada da distribuição.
import React from 'react';
import { createRoot } from 'react-dom/client';
import BackupPage from '../src/pages/BackupPage.jsx';
import { db } from '../src/db.js';
import '../src/index.css';

globalThis.fixtureDb = db;
createRoot(document.getElementById('root')).render(<BackupPage profile={{ gmail: 'conta.teste@example.invalid' }} onRestore={() => { globalThis.restored = true; }}/>);
