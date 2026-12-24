// Local test entry point; not part of the production bundle.
import React from 'react';
import {createRoot} from 'react-dom/client';
import EbdPage from '../src/pages/EbdPage';
import '../src/index.css';
import {db} from '../src/db';
window.seedEbdLegacy=()=>db.ebd.add({classe:'Adultos',data:'2026-01-04',presentes:6,oferta:'5,00'});
createRoot(document.getElementById('root')).render(<EbdPage/>);
