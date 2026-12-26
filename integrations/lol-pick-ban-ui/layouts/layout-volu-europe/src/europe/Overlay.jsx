import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import cx from 'classnames';

import css from './style/index.module.scss';
import EventHeader from './EventHeader';
import TeamPanel from './TeamPanel';
import PhaseTimer from './PhaseTimer';

const PHASES = {
    'BAN PHASE 1': 'Fase de baneos 1',
    'BAN PHASE 2': 'Fase de baneos 2',
    'PICK PHASE 1': 'Fase de elección 1',
    'PICK PHASE 2': 'Fase de elección 2'
};

const CINTA_POR_DEFECTO = ['Anáhuac Esports', 'League of Legends', 'Torneo interuniversitario', 'Picks y baneos'];

/* Orden real de un draft: B1 R1 B2 R2 B3 R3 · P1 R1 R2 P2 P3 R3 · R4 B4 R5 B5 · R6 B6 B7 R7
   Cada acción ocupa 3 s en el modo demo. */
const GUION = [
    { equipo: 'azul', tipo: 'ban', slot: 0, id: 'Yasuo', nombre: 'Yasuo' },
    { equipo: 'rojo', tipo: 'ban', slot: 0, id: 'Darius', nombre: 'Darius' },
    { equipo: 'azul', tipo: 'ban', slot: 1, id: 'Akali', nombre: 'Akali' },
    { equipo: 'rojo', tipo: 'ban', slot: 1, id: 'Zed', nombre: 'Zed' },
    { equipo: 'azul', tipo: 'ban', slot: 2, id: 'Vex', nombre: 'Vex' },
    { equipo: 'rojo', tipo: 'ban', slot: 2, id: 'Syndra', nombre: 'Syndra' },

    { equipo: 'azul', tipo: 'pick', slot: 0, id: 'Aatrox', nombre: 'Aatrox', jugador: 'LinceSupremo', hechizos: ['SummonerFlash', 'SummonerTeleport'] },
    { equipo: 'rojo', tipo: 'pick', slot: 0, id: 'Camille', nombre: 'Camille', jugador: 'BúhoTáctico', hechizos: ['SummonerFlash', 'SummonerTeleport'] },
    { equipo: 'rojo', tipo: 'pick', slot: 1, id: 'Viego', nombre: 'Viego', jugador: 'EcoRojo', hechizos: ['SummonerFlash', 'SummonerSmite'] },
    { equipo: 'azul', tipo: 'pick', slot: 1, id: 'LeeSin', nombre: 'Lee Sin', jugador: 'CazadorUAM', hechizos: ['SummonerFlash', 'SummonerSmite'] },
    { equipo: 'azul', tipo: 'pick', slot: 2, id: 'Orianna', nombre: 'Orianna', jugador: 'RelojeroX', hechizos: ['SummonerFlash', 'SummonerTeleport'] },
    { equipo: 'rojo', tipo: 'pick', slot: 2, id: 'Azir', nombre: 'Azir', jugador: 'EmperadorITAM', hechizos: ['SummonerFlash', 'SummonerTeleport'] },

    { equipo: 'rojo', tipo: 'ban', slot: 3, id: 'Sejuani', nombre: 'Sejuani' },
    { equipo: 'azul', tipo: 'ban', slot: 3, id: 'Rakan', nombre: 'Rakan' },
    { equipo: 'rojo', tipo: 'ban', slot: 4, id: 'Samira', nombre: 'Samira' },
    { equipo: 'azul', tipo: 'ban', slot: 4, id: 'Nautilus', nombre: 'Nautilus' },

    { equipo: 'rojo', tipo: 'pick', slot: 3, id: 'Kaisa', nombre: "Kai'Sa", jugador: 'VoidRunner', hechizos: ['SummonerFlash', 'SummonerHeal'] },
    { equipo: 'azul', tipo: 'pick', slot: 3, id: 'Jinx', nombre: 'Jinx', jugador: 'PólvoraFina', hechizos: ['SummonerFlash', 'SummonerHeal'] },
    { equipo: 'azul', tipo: 'pick', slot: 4, id: 'Leona', nombre: 'Leona', jugador: 'AuroraSol', hechizos: ['SummonerFlash', 'SummonerDot'] },
    { equipo: 'rojo', tipo: 'pick', slot: 4, id: 'Thresh', nombre: 'Thresh', jugador: 'CadenaFría', hechizos: ['SummonerFlash', 'SummonerDot'] }
];

const FASES = [
    { inicio: 0, fin: 5, clave: 'BAN PHASE 1' },
    { inicio: 6, fin: 11, clave: 'PICK PHASE 1' },
    { inicio: 12, fin: 15, clave: 'BAN PHASE 2' },
    { inicio: 16, fin: 19, clave: 'PICK PHASE 2' }
];

const SEGUNDOS_POR_ACCION = 3;

const construirDemo = (base, indice) => {
    const picks = () => Array.from({ length: 5 }).map(() => ({ champion: {} }));
    const bans = () => Array.from({ length: 5 }).map(() => ({ champion: {} }));

    const azul = { isActive: false, picks: picks(), bans: bans() };
    const rojo = { isActive: false, picks: picks(), bans: bans() };

    GUION.forEach((accion, posicion) => {
        const enCurso = posicion === indice;
        const hecho = posicion < indice;
        if (!enCurso && !hecho) return;

        const equipo = accion.equipo === 'azul' ? azul : rojo;

        if (accion.tipo === 'ban') {
            equipo.bans[accion.slot] = {
                champion: {
                    idName: accion.id,
                    name: accion.nombre,
                    squareImg: `${base}/champion/${accion.id}_square.png`,
                    splashImg: `${base}/champion/${accion.id}_splash.jpg`
                },
                isActive: enCurso,
                locked: hecho
            };
        } else {
            equipo.picks[accion.slot] = {
                displayName: accion.jugador,
                champion: {
                    idName: accion.id,
                    name: accion.nombre,
                    loadingImg: `${base}/champion/${accion.id}_loading.jpg`,
                    splashImg: `${base}/champion/${accion.id}_splash.jpg`
                },
                spell1: { icon: `${base}/spell/${accion.hechizos[0]}.png` },
                spell2: { icon: `${base}/spell/${accion.hechizos[1]}.png` },
                isActive: enCurso,
                locked: hecho
            };
        }

        if (enCurso) equipo.isActive = true;
    });

    const fase = FASES.find((f) => indice >= f.inicio && indice <= f.fin) || FASES[0];

    return {
        champSelectActive: true,
        leagueConnected: true,
        state: fase.clave,
        finFase: (fase.fin + 1) * SEGUNDOS_POR_ACCION,
        blueTeam: azul,
        redTeam: rojo
    };
};

const resolverFotos = (jugadores) => {
    const porNick = new Map();
    const porCuenta = new Map();

    (jugadores || []).forEach((jugador) => {
        if (!jugador || !jugador.foto) return;
        if (jugador.nick) porNick.set(String(jugador.nick).toLowerCase(), jugador.foto);
        if (jugador.alias) porNick.set(String(jugador.alias).toLowerCase(), jugador.foto);
        if (jugador.cuenta) porCuenta.set(String(jugador.cuenta).split('#')[0].toLowerCase(), jugador.foto);
    });

    return (pick, hueco) => {
        const display = ((pick && pick.displayName) || '').toLowerCase();
        const apodo = String((hueco && (hueco.apodo || hueco.nombre)) || '').toLowerCase();
        return porNick.get(apodo) || porNick.get(display) || porCuenta.get(display) || '';
    };
};

const pickTeam = (brand, side, config, key) => {
    const data = (brand && brand[key]) || {};
    const fallback = (config && config.frontend && config.frontend[side === 'blue' ? 'blueTeam' : 'redTeam']) || {};
    return {
        name: data.nombre || fallback.name || (side === 'blue' ? 'Equipo azul' : 'Equipo rojo'),
        tag: data.siglas || '',
        logo: data.logo || null,
        accent: data.color || fallback.color || '#ff6b1a',
        entrenador: data.entrenador || '',
        entrenadorFoto: data.entrenadorFoto || '',
        wins: (brand && side === 'blue' ? brand.victoriasAzul : brand && brand.victoriasRojo)
            ?? fallback.score ?? 0,
        jugadores: data.jugadores || []
    };
};

const contar = (team) => {
    if (!team) return { hechas: 0, total: 0 };
    const picks = team.picks || [];
    const bans = team.bans || [];
    const hechas = [...picks, ...bans].filter((item) => item.champion && item.champion.name).length;
    return { hechas, total: picks.length + bans.length };
};

/* Fondo del héroe con doble capa: la imagen nueva se decodifica fuera de
   pantalla y solo entonces entra con fundido, así el cambio de campeón no
   cuesta cuadros ni se ve la decodificación en vivo. */
const FondoHeroe = ({ url }) => {
    const [capas, setCapas] = useState(() => (url ? [{ id: 0, url, on: true }] : []));
    const contador = useRef(0);

    useEffect(() => {
        if (!url) return undefined;
        let vivo = true;

        const entrar = () => {
            if (!vivo) return;
            contador.current += 1;
            const nueva = { id: contador.current, url, on: false };
            setCapas((previas) => {
                if (previas.length && previas[previas.length - 1].url === url) return previas;
                return [...previas.slice(-1), nueva];
            });
            // El fundido arranca en el siguiente cuadro: la capa nueva ya tiene
            // su bitmap listo y la transición la resuelve el compositor.
            requestAnimationFrame(() => {
                if (!vivo) return;
                setCapas((previas) => previas.map((capa) => (capa.id === nueva.id ? { ...capa, on: true } : capa)));
            });
        };

        const imagen = new Image();
        imagen.src = url;
        if (imagen.decode) {
            imagen.decode().then(entrar).catch(entrar);
        } else {
            imagen.onload = entrar;
        }

        return () => { vivo = false; };
    }, [url]);

    return (
        <>
            {capas.map((capa) => (
                <img
                    key={capa.id}
                    className={cx(css.heroeFondo, { [css.heroeFondoOn]: capa.on })}
                    src={capa.url}
                    alt=""
                    draggable="false"
                    decoding="async"
                />
            ))}
        </>
    );
};

/* Polvo en suspensión del estado de espera: posiciones fijas para que no se
   recoloquen cada segundo cuando el reloj repinta el overlay. */
const POLVO_IDLE = Array.from({ length: 18 }).map((_, i) => ({
    left: `${(i * 5.5 + 3.5) % 100}%`,
    tamano: `${2 + (i % 3)}px`,
    duracion: `${15 + (i % 5) * 3.5}s`,
    retraso: `${-((i * 2.3) % 24)}s`
}));

/* Ambiente de "Elección de campeones": auroras que derivan, anillos que giran
   despacio y polvo que sube. Movimiento lento y de baja intensidad, en una
   sola capa translúcida y sin filtros caros, para acompañar sin distraer. */
const FondoIdle = () => (
    <div className={css.idleFondo} aria-hidden="true">
        <span className={css.idleRejilla} />
        <span className={css.idleAurora} />
        <span className={cx(css.idleAurora, css.idleAuroraB)} />
        <span className={cx(css.idleAurora, css.idleAuroraC)} />
        <span className={css.idleHalo} />
        <span className={css.idleHaloDos} />
        <span className={css.idlePolvo}>
            {POLVO_IDLE.map((p, i) => (
                <i
                    key={i}
                    style={{
                        left: p.left,
                        width: p.tamano,
                        height: p.tamano,
                        animationDuration: p.duracion,
                        animationDelay: p.retraso
                    }}
                />
            ))}
        </span>
    </div>
);

const Overlay = ({ state, config, brand, jugadores }) => {
    const params = new URLSearchParams(window.location.search);
    const transparent = params.get('fondo') === 'transparente';
    const hideIdle = params.get('idle') === 'oculto';
    const demo = params.has('demo');
    const pasoFijo = params.get('paso');
    const evento = params.get('evento');

    useEffect(() => {
        const fit = () => document.documentElement.style.setProperty('--draft-scale',
            String(Math.min(window.innerWidth / 1920, window.innerHeight / 1080, 1)));
        fit();
        window.addEventListener('resize', fit);
        return () => {
            window.removeEventListener('resize', fit);
            document.documentElement.style.removeProperty('--draft-scale');
        };
    }, []);

    const misiones = (brand && Array.isArray(brand.cinta) && brand.cinta.length)
        ? brand.cinta.filter((t) => String(t || '').trim())
        : (evento ? ['Anáhuac Esports', 'League of Legends', evento, 'Picks y baneos'] : CINTA_POR_DEFECTO);

        const backendUrl = params.get('backend') || (Window.PB && Window.PB.backend) || '';
    const httpBackend = backendUrl ? backendUrl.replace('ws://', 'http://').replace('wss://', 'https://') : '';
    const cacheBase = demo ? '/draft-cache/16.19.1' : httpBackend ? `${httpBackend}/cache/16.19.1` : 'http://127.0.0.1:8999/cache/16.19.1';

    // ── Simulación del modo demo: recorre el guion como un draft real ──
    const [tick, setTick] = useState(0);
    useEffect(() => {
        if (!demo || pasoFijo != null) return undefined;
        const id = setInterval(() => setTick((t) => t + 1), 1000);
        return () => clearInterval(id);
    }, [demo, pasoFijo]);

    const ciclo = GUION.length * SEGUNDOS_POR_ACCION;
    const tickDemo = pasoFijo != null
        ? Math.min(ciclo - 1, Math.max(0, Number(pasoFijo) || 0) * SEGUNDOS_POR_ACCION + 2)
        : tick % ciclo;
    const indiceDemo = Math.floor(tickDemo / SEGUNDOS_POR_ACCION);

    // El equipamiento solo se recalcula al cambiar de acción: el resto de los
    // segundos únicamente avanza el reloj, así los hijos memoizados no repintan.
    const demoEquipos = useMemo(
        () => (demo ? construirDemo(cacheBase, indiceDemo) : null),
        [demo, cacheBase, indiceDemo]
    );

    // El equipamiento solo se recalcula al cambiar de acción; el reloj viaja
    // aparte para que los hijos memoizados no repinten cada segundo.
    const view = useMemo(() => (demo ? demoEquipos : state), [demo, demoEquipos, state]);
    const timer = demo
        ? Math.max(1, ((demoEquipos && demoEquipos.finFase) || 1) - tickDemo)
        : (view && view.timer);

    const activate = Boolean(view && view.champSelectActive);

    // ── Cortinilla de presentación al empezar el draft ──
    const [intro, setIntro] = useState(false);
    const previo = useRef(false);
    const heroeRef = useRef('');

    // Silueta por defecto: si existe el PNG del usuario se usa; si no, el SVG.
    const [defectos, setDefectos] = useState({ jugador: '', dt: '' });
    useEffect(() => {
        let vivo = true;
        const PUB = process.env.PUBLIC_URL || '';
        const probar = async (png, svg) => {
            try {
                const respuesta = await fetch(png, { method: 'HEAD' });
                return respuesta.ok ? png : svg;
            } catch {
                return svg;
            }
        };
        Promise.all([
            probar(`${PUB}/default-jugador.png`, `${PUB}/default-jugador.svg`),
            probar(`${PUB}/default-dt.png`, `${PUB}/default-dt.svg`)
        ]).then(([jugador, dt]) => { if (vivo) setDefectos({ jugador, dt }); });
        return () => { vivo = false; };
    }, []);

    useEffect(() => {
        if (activate && !previo.current) {
            setIntro(true);
            const id = setTimeout(() => setIntro(false), 4400);
            previo.current = activate;
            return () => clearTimeout(id);
        }
        previo.current = activate;
        return undefined;
    }, [activate]);

    const resolverFoto = useMemo(() => resolverFotos(jugadores), [jugadores]);

    const left = useMemo(() => pickTeam(brand, 'blue', config, 'azul'), [brand, config]);
    const right = useMemo(() => pickTeam(brand, 'red', config, 'rojo'), [brand, config]);
    const bo = Number(brand && brand.bo) > 0 ? Number(brand.bo) : 3;

    const azul = useMemo(() => (view && view.blueTeam) || {}, [view]);
    const rojo = useMemo(() => (view && view.redTeam) || {}, [view]);

    const fotosAzul = useMemo(
        () => (azul.picks || []).map((pick, i) => resolverFoto(pick, left.jugadores[i])),
        [azul.picks, resolverFoto, left.jugadores]
    );
    const fotosRojo = useMemo(
        () => (rojo.picks || []).map((pick, i) => resolverFoto(pick, right.jugadores[i])),
        [rojo.picks, resolverFoto, right.jugadores]
    );

    const turno = azul.isActive ? left : rojo.isActive ? right : null;

    const cuentaAzul = useMemo(() => contar(azul), [azul]);
    const cuentaRojo = useMemo(() => contar(rojo), [rojo]);
    const hechas = cuentaAzul.hechas + cuentaRojo.hechas;
    const total = (cuentaAzul.total + cuentaRojo.total) || 20;
    const avance = Math.round((hechas / total) * 100);

    // La serie viaja como objeto estable para que el reloj memoizado no repinte.
    const serie = useMemo(
        () => ({ azul: left.wins, rojo: right.wins, bo, colorAzul: left.accent, colorRojo: right.accent }),
        [left.wins, right.wins, bo, left.accent, right.accent]
    );

    // Atmósfera: el splash del campeón en turno domina el fondo. Se conserva
    // el último para que no parpadee entre acciones.
    const pickActivo = [...(azul.picks || []), ...(rojo.picks || [])].find((p) => p && p.isActive && p.champion && p.champion.name);
    const banActivo = [...(azul.bans || []), ...(rojo.bans || [])].find((b) => b && b.isActive && b.champion && b.champion.name);
    const splash = (pickActivo && pickActivo.champion.splashImg) || (banActivo && banActivo.champion.splashImg) || '';
    if (splash) heroeRef.current = splash;
    const heroe = heroeRef.current;
    const splashActivo = Boolean(pickActivo || banActivo);

    if (!activate && hideIdle) {
        return null;
    }

    const phaseKey = (view && view.state) || '';
    const phase = PHASES[phaseKey] || 'Preparación';
    const faseTipo = phaseKey.indexOf('BAN') === 0 ? 'ban' : 'pick';
    const enBaneo = Boolean(activate) && faseTipo === 'ban';
    const heroeHost = typeof document !== 'undefined' ? document.getElementById('draft-hero') : null;
    const heroeLayer = activate && !transparent && heroeHost ? createPortal(
        <div className={cx(css.heroeMarco, { [css.heroeBan]: enBaneo, [css.heroeIdle]: !splashActivo })}>
            <FondoHeroe url={heroe} />
        </div>,
        heroeHost
    ) : null;

    return (
        <>
        <div className={transparent ? 'stage stage--transparente stage--draft' : 'stage stage--draft'}>
            <div className={css.velo} />
            <div className={cx(css.veloRojo, { [css.veloRojoOn]: enBaneo })} />

            <div className={css.marco}>
                <EventHeader
                    etiqueta="Draft en curso"
                    phase={activate ? phase : null}
                    bo={bo}
                    competencia={(brand && brand.competencia) || ''}
                    competenciaLogo={(brand && brand.competenciaLogo) || ''}
                />

                {activate ? (
                    <>
                        <div className={css.progreso}>
                            <div className="pista"><i style={{ width: `${avance}%` }} /></div>
                            <div className={css.progresoNota}>{hechas} / {total}</div>
                        </div>

                        <main className={css.arena}>
                            <TeamPanel
                                side="blue"
                                name={left.name}
                                tag={left.tag}
                                logo={left.logo}
                                accent={left.accent}
                                entrenador={left.entrenador}
                                entrenadorFoto={left.entrenadorFoto}
                                picks={azul.picks || []}
                                bans={azul.bans || []}
                                fotos={fotosAzul}
                                active={Boolean(azul.isActive)}
                                fase={faseTipo}
                                avatarDefecto={defectos.jugador}
                                dtDefecto={defectos.dt}
                            />

                            <PhaseTimer
                                timer={timer}
                                phase={phaseKey}
                                turno={turno}
                                serie={serie}
                                fijo={pasoFijo != null}
                            />

                            <TeamPanel
                                side="red"
                                name={right.name}
                                tag={right.tag}
                                logo={right.logo}
                                accent={right.accent}
                                entrenador={right.entrenador}
                                entrenadorFoto={right.entrenadorFoto}
                                picks={rojo.picks || []}
                                bans={rojo.bans || []}
                                fotos={fotosRojo}
                                active={Boolean(rojo.isActive)}
                                fase={faseTipo}
                                avatarDefecto={defectos.jugador}
                                dtDefecto={defectos.dt}
                            />
                        </main>
                    </>
                ) : (
                    <>
                        <FondoIdle />
                        <main className={css.idle}>
                            <div className="etiqueta entra entra--2"><i></i>Previo al draft</div>
                            <h1 className="titulo-xl entra entra--3" style={{ marginTop: 0 }}>
                                Elección de <br /><span className="acento">campeones</span>
                            </h1>
                            <div className="linea-acento entra entra--4" style={{ width: 260 }} />
                        </main>
                    </>
                )}
            </div>

            {activate ? <div className={css.banda} key={phaseKey} /> : null}

            {intro && activate ? (
                <div className={css.intro}>
                    <span className={css.introAnillo} />
                    <span className={css.introRadar} />
                    <span className={css.introRejilla} />
                    <span className={cx(css.introReticula, css.introReticulaIzq)} />
                    <span className={cx(css.introReticula, css.introReticulaDer)} />
                    <span className={cx(css.introPanel, css.introPanelIzq)} />
                    <span className={cx(css.introPanel, css.introPanelDer)} />

                    <div className={css.introEscena}>
                        <div className={css.introTiembla}>
                            <div className={cx(css.introLado, css.introAzul)}>
                                <span className={css.introEscudoCaja}>
                                    <span className={css.introHalo} />
                                    {left.logo
                                        ? <img className={css.introEscudo} src={left.logo} alt="" draggable="false" />
                                        : <b className={css.introEscudoSiglas}>{String(left.tag || left.name || '?').slice(0, 3)}</b>}
                                    <span className={cx(css.introAnilloLado, css.introAnilloLadoUno)} />
                                    <span className={cx(css.introAnilloLado, css.introAnilloLadoDos)} />
                                </span>
                                <span className="migas">Lado azul</span>
                                <b>{left.name}</b>
                                <span className={css.introDatos}><i /><i /><i /></span>
                            </div>

                            <div className={css.introCentro}>
                                <span className={css.introRombo} />
                                <span className={cx(css.introRombo, css.introRomboDos)} />
                                <span className={cx(css.introBroche, css.introBrocheUno)} />
                                <span className={cx(css.introBroche, css.introBrocheDos)} />
                                <span className={cx(css.introBroche, css.introBrocheTres)} />
                                <span className={cx(css.introBroche, css.introBrocheCuatro)} />
                                <span className={css.introVsMarca}>Draft</span>
                                <b>VS</b>
                                <span className={css.introChoque} />
                                <span className={cx(css.introChoque, css.introChoqueDos)} />
                            </div>

                            <div className={cx(css.introLado, css.introRojo)}>
                                <span className={css.introEscudoCaja}>
                                    <span className={css.introHalo} />
                                    {right.logo
                                        ? <img className={css.introEscudo} src={right.logo} alt="" draggable="false" />
                                        : <b className={css.introEscudoSiglas}>{String(right.tag || right.name || '?').slice(0, 3)}</b>}
                                    <span className={cx(css.introAnilloLado, css.introAnilloLadoUno)} />
                                    <span className={cx(css.introAnilloLado, css.introAnilloLadoDos)} />
                                </span>
                                <span className="migas">Lado rojo</span>
                                <b>{right.name}</b>
                                <span className={css.introDatos}><i /><i /><i /></span>
                            </div>
                        </div>
                    </div>

                    <span className={css.introFlash} />
                </div>
            ) : null}

            <div className="cinta">
                <div>
                    {misiones.map((texto, index) => <span key={`a-${index}`}>{texto}</span>)}
                    {misiones.map((texto, index) => <span key={`b-${index}`}>{texto}</span>)}
                </div>
            </div>
        </div>
        {heroeLayer}
        </>
    );
};

export default Overlay;
