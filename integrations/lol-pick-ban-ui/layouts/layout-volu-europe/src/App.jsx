import React, {useEffect, useState} from 'react';
import Overlay from "./europe/Overlay";
import convertState from './convertState';
import Error from './Error';

function App() {
    const [globalState, setGlobalState] = useState({});
    const [brand, setBrand] = useState(null);
    const [jugadores, setJugadores] = useState([]);
    const [config, setConfig] = useState({
        frontend: {
            scoreEnabled: false,
            spellsEnabled: true,
            coachesEnabled: false,
            blueTeam: {
                name: "Team Blue",
                score: 0,
                coach: "",
                color: "rgb(0,151,196)"
            },
            redTeam: {
                name: "Team Red",
                score: 0,
                coach: "",
                color: "rgb(222,40,70)"
            },
            patch: ""
        }
    });
    const [error, setError] = useState('');

    useEffect(() => {
        Window.PB.on('newState', state => {
            setGlobalState(state.state);
            setConfig(state.state.config);
        });

        Window.PB.on('heartbeat', hb => {
            setConfig(hb.config);
        });

        try {
            if (!new URLSearchParams(window.location.search).has('demo')) Window.PB.start();
        } catch {
            setError('error: failed to read backend url query param. make sure you set ?backend=ws://[ip]:[port] as query parameter.')
        }
    }, []);

    // Marca del evento y equipos desde OBS FOX (seccion Equipos).
    useEffect(() => {
        let alive = true;
        let ultimo = '';

        const load = async () => {
            try {
                const response = await fetch('/api/hud', { cache: 'no-store' });
                if (!response.ok || !alive) return;
                const texto = await response.text();
                // Sin cambios reales no se toca el estado: el overlay no repinta
                // los 20 picks ni los 10 baneos cada sondeo.
                if (texto === ultimo) return;
                ultimo = texto;
                setBrand(JSON.parse(texto));
            } catch {
                // Sin backend de OBS FOX: el overlay usa la configuracion de RCVolus.
            }
        };

        load();
        // Sondeo corto: el marcador, el BO y los equipos de la cabina entran
        // al overlay casi al instante.
        const timer = setInterval(load, 3000);
        return () => { alive = false; clearInterval(timer); };
    }, []);

    // Directorio de jugadores para mostrar su foto en los picks cuando exista.
    useEffect(() => {
        let alive = true;
        let ultimo = '';

        const load = async () => {
            try {
                const response = await fetch('/api/jugadores', { cache: 'no-store' });
                if (!response.ok || !alive) return;
                const texto = await response.text();
                if (texto === ultimo) return;
                ultimo = texto;
                const datos = JSON.parse(texto);
                setJugadores((datos && datos.jugadores) || []);
            } catch {
                // Sin directorio: los picks usan iniciales.
            }
        };

        load();
        const timer = setInterval(load, 15000);
        return () => { alive = false; clearInterval(timer); };
    }, []);

    if (Window.PB.getQueryVariable('status') === '1') {
        const status = {
            backend: Window.PB.getQueryVariable('backend'),
            error: error,
            config: config,
            state: { ...globalState, config: undefined, blueTeam: JSON.stringify(globalState.blueTeam), redTeam: JSON.stringify(globalState.redTeam) }
        }
        return <Error message={`status: ${JSON.stringify(status, undefined, 4)}`} isStatus />
    }

    if (error) {
        return <Error message={error} />
    }

    if (config) {
        return (
            <div className="App">
                <Overlay state={convertState(globalState, Window.PB.backend)} config={config} brand={brand} jugadores={jugadores}/>
            </div>
        );
    } else {
        return (
            <Error message='Unable to load configuration' />
        )
    }
}

export default App;
