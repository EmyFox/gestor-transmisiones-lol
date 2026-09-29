import React, { useEffect, useState } from 'react';
import cx from 'classnames';

import css from './style/index.module.scss';

const Reloj = () => {
    const [now, setNow] = useState(new Date());

    useEffect(() => {
        const id = setInterval(() => setNow(new Date()), 1000);
        return () => clearInterval(id);
    }, []);

    const dos = (n) => String(n).padStart(2, '0');

    return <div className={css.reloj}>{dos(now.getHours()) + ':' + dos(now.getMinutes())}</div>;
};

const EventHeader = ({ etiqueta, phase, bo, competencia, competenciaLogo }) => (
    <header className={css.cabecera}>
        <div className="marca entra entra--1">
            <img className={css.marcaEscudo} src={`${process.env.PUBLIC_URL || ''}/anahuac-isotipo.png`} alt="" />
            ANÁHUAC <em>ESPORTS</em>
        </div>

        <div className={cx(css.centro, 'entra entra--2')}>
            {phase ? (
                <>
                    <div className="etiqueta"><i></i>{etiqueta}</div>
                    <div className={css.fase} key={phase}>{phase}</div>
                </>
            ) : null}
        </div>

        <div className={cx(css.derecha, 'entra entra--1')}>
            {(competencia || competenciaLogo) ? (
                <div className={css.competencia}>
                    {competenciaLogo ? (
                        <img className={css.competenciaLogo} src={competenciaLogo} alt="" draggable="false" />
                    ) : null}
                    {competencia ? <span className={css.competenciaNombre}>{competencia}</span> : null}
                </div>
            ) : null}
            <div className="migas">Mejor de {bo}</div>
            <Reloj />
        </div>
    </header>
);

export default EventHeader;
