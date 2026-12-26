import React from 'react';
import cx from 'classnames';
import Champion3D, { championKey } from './Champion3D';

import css from './style/index.module.scss';

const CD = 'https://raw.communitydragon.org/latest/plugins/rcp-fe-lol-champ-select/global/default/svg/position-';

const ROLES = [
    { clave: 'TOP', icono: `${CD}top.svg` },
    { clave: 'JGL', icono: `${CD}jungle.svg` },
    { clave: 'MID', icono: `${CD}middle.svg` },
    { clave: 'ADC', icono: `${CD}bottom.svg` },
    { clave: 'SUP', icono: `${CD}utility.svg` }
];

const PickCard = ({ pick, index, active, locked, foto, avatarDefecto }) => {
    const rol = ROLES[index] || ROLES[0];
    const champion = (pick && pick.champion) || {};
    const filled = Boolean(champion.name && champion.loadingImg);
    const modelId = championKey(champion);
    const use3D = new URLSearchParams(window.location.search).get('modelos') !== 'off';
    const spell1 = pick && pick.spell1 && pick.spell1.icon;
    const spell2 = pick && pick.spell2 && pick.spell2.icon;

    return (
        <article className={cx(css.pick, { [css.pickActivo]: active, [css.pickBloqueado]: locked })}>
            <div className={css.pickMarco}>
                {filled
                    ? <img className={css.pickArte} src={champion.loadingImg} alt="" draggable="false" />
                    : <div className={css.pickVacio}><span>{rol.clave}</span></div>}

                {filled && use3D && modelId ? <Champion3D key={modelId} id={modelId} splash={champion.splashCenteredImg || champion.splashImg || champion.loadingImg} /> : null}

                <span className={css.pickRol}>
                    <img src={rol.icono} alt="" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
                    {rol.clave}
                </span>

                {filled && spell1 && spell2 ? (
                    <span className={css.pickHechizos}>
                        <img src={spell1} alt="" />
                        <img src={spell2} alt="" />
                    </span>
                ) : null}

                {/* Retrato del jugador: su foto o la silueta por defecto. */}
                {filled ? (
                    <span className={cx(css.pickAvatar, { [css.pickAvatarDefecto]: !foto })}>
                        <img src={foto || avatarDefecto} alt="" draggable="false" />
                        <i className={css.pickAvatarAnillo} />
                    </span>
                ) : null}

                {filled ? <i className={css.pickBrillo} /> : null}
                {locked ? <i className={css.pickSello} /> : null}
            </div>

            <div className={css.pickPie}>
                <span className={css.pickJugador}>{pick && pick.displayName ? pick.displayName : 'Por asignar'}</span>
                <span className={css.pickCampeon}>{filled ? champion.name : '—'}</span>
            </div>
        </article>
    );
};

export default React.memo(PickCard);
