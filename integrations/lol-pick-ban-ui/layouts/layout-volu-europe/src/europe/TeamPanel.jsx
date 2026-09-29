import React, { useMemo } from 'react';
import cx from 'classnames';

import css from './style/index.module.scss';
import PickCard from './PickCard';
import BanRow from './BanRow';

const TeamPanel = ({ side, name, tag, logo, accent, entrenador, entrenadorFoto, picks, bans, fotos, active, fase, avatarDefecto, dtDefecto }) => {
    const slots = useMemo(
        () => Array.from({ length: 5 }).map((_, index) => picks[index] || null),
        [picks]
    );

    // La ficha del DT se memoiza: si no, cada render entrega un elemento nuevo
    // y el memo de BanRow se rompe.
    const dt = useMemo(() => (
        <div className={css.equipoDt}>
            <span className={cx(css.equipoDtFoto, { [css.equipoDtDefecto]: !entrenadorFoto })}>
                <img src={entrenadorFoto || dtDefecto} alt="" draggable="false" />
            </span>
            <span className={css.equipoDtTexto}>
                <i>DT</i>
                <b className={cx(css.equipoDtNombre, { [css.equipoDtVacio]: !entrenador })}>
                    {entrenador || 'Por definir'}
                </b>
            </span>
        </div>
    ), [entrenador, entrenadorFoto, dtDefecto]);

    return (
        <section className={cx(
            css.equipo,
            side === 'blue' ? css.equipoAzul : css.equipoRojo,
            fase === 'ban' ? css.equipoBan : css.equipoPick,
            { [css.equipoActivo]: active }
        )}>
            <div className={css.equipoCab}>
                <div className={css.equipoLogo}>
                    {logo
                        ? <img src={logo} alt="" />
                        : <span>{(tag || name || '?').slice(0, 3)}</span>}
                </div>
                <div className={css.equipoMeta}>
                    <div className={css.equipoNombre}>{name}</div>
                    <div className={css.equipoSub}>
                        <span className={css.equipoColor} style={{ background: accent }} />
                        <span className={css.equipoTag}>{tag || (side === 'blue' ? 'Lado azul' : 'Lado rojo')}</span>
                    </div>
                </div>
            </div>

            <div className={css.equipoRegla}><i /></div>

            <div className={css.picks}>
                {slots.map((pick, index) => (
                    <PickCard
                        key={index}
                        pick={pick}
                        index={index}
                        active={Boolean(pick && pick.isActive)}
                        locked={Boolean(pick && pick.locked)}
                        foto={(fotos && fotos[index]) || ''}
                        avatarDefecto={avatarDefecto}
                    />
                ))}
            </div>

            {/* El cuerpo técnico va en la fila de baneos, en el borde exterior. */}
            <BanRow bans={bans} side={side} dt={dt} />
        </section>
    );
};

export default React.memo(TeamPanel);
