import React, { useEffect, useRef } from 'react';
import cx from 'classnames';

import css from './style/index.module.scss';

const PhaseTimer = ({ timer, phase, turno, serie, fijo }) => {
    const ringRef = useRef(null);
    const numRef = useRef(null);
    const clockRef = useRef({ target: 0, max: 1, phase: null, last: 0 });

    // La cifra oficial llega una vez por segundo; aquí se interpola por frame
    // para que el anillo y la cuenta avancen de forma continua.
    useEffect(() => {
        const clock = clockRef.current;
        const received = timer || 0;

        if (clock.phase !== phase) {
            clock.phase = phase;
            clock.max = Math.max(received, 1);
        }
        if (received > clock.max) clock.max = received;
        if (received > clock.last + 1) clock.max = received;

        clock.last = received;
        clock.target = performance.now() + received * 1000;
    }, [timer, phase]);

    useEffect(() => {
        let raf;
        // Solo se toca el DOM cuando el valor mostrado cambia de verdad: el
        // anillo avanza en cuartos de punto (imperceptible) y la cifra por
        // segundo. Se evita repintar el conic-gradient 60 veces por segundo.
        const pintado = { avance: -1, cifra: '' };
        const loop = () => {
            const clock = clockRef.current;
            const remaining = fijo
                ? clock.last
                : Math.max(0, (clock.target - performance.now()) / 1000);
            const avance = clock.max > 0 ? Math.min(100, Math.max(0, (1 - remaining / clock.max) * 100)) : 0;

            const paso = Math.round(avance * 4) / 4;
            if (ringRef.current && paso !== pintado.avance) {
                pintado.avance = paso;
                ringRef.current.style.background =
                    `conic-gradient(var(--naranja) ${paso}%, var(--linea) ${paso}%)`;
            }

            const cifra = String(Math.ceil(remaining)).padStart(2, '0');
            if (numRef.current && cifra !== pintado.cifra) {
                pintado.cifra = cifra;
                numRef.current.textContent = cifra;
            }

            raf = requestAnimationFrame(loop);
        };

        raf = requestAnimationFrame(loop);
        return () => cancelAnimationFrame(raf);
    }, [fijo]);

    const bo = Math.max(1, serie.bo || 3);
    const ganadasAzul = Math.min(Math.max(0, serie.azul || 0), bo);
    const ganadasRojo = Math.min(Math.max(0, serie.rojo || 0), bo);
    const urgente = Number(timer) > 0 && Number(timer) <= 5;

    return (
        <div className={cx(css.eje, { [css.ejeUrgente]: urgente })}>
            <div className={css.turno}>
                <div className="migas">{turno ? 'Turno' : 'Preparación'}</div>
                {turno ? (
                    <div className={css.turnoEquipo} key={turno.name}>
                        <span className={css.turnoColor} style={{ background: turno.color }} />
                        {turno.name}
                    </div>
                ) : null}
            </div>

            <div className="anillo" ref={ringRef} style={{ width: 236, height: 236 }}>
                <div className={css.anilloTexto}>
                    <div className={css.anilloCifra} ref={numRef}>00</div>
                    <div className={css.anilloNota}>Restante</div>
                </div>
            </div>

            <div className={css.serie}>
                <div className="migas">Serie</div>
                <div className={css.serieCifra}>
                    {serie.azul || 0}<b> — </b>{serie.rojo || 0}
                </div>
                <div className={css.pips}>
                    {Array.from({ length: bo }).map((_, index) => {
                        // Las victorias azules prenden desde la izquierda y las
                        // rojas desde la derecha; así el propio color cuenta el
                        // marcador sin un divisor que parezca 2 vs 1.
                        const esAzul = index < ganadasAzul;
                        const esRojo = index >= bo - ganadasRojo;
                        return (
                            <span
                                key={index}
                                className={cx(css.pip, {
                                    [css.pipAzul]: esAzul,
                                    [css.pipRojo]: esRojo && !esAzul
                                })}
                                style={esAzul
                                    ? { background: serie.colorAzul || undefined }
                                    : esRojo
                                        ? { background: serie.colorRojo || undefined }
                                        : undefined}
                            />
                        );
                    })}
                </div>
            </div>
        </div>
    );
};

export default React.memo(PhaseTimer);
