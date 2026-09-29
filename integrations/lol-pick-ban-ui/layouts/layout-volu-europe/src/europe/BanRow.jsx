import React from 'react';
import cx from 'classnames';

import css from './style/index.module.scss';

const BanRow = ({ bans, side, dt }) => {
    const slots = Array.from({ length: 5 }).map((_, index) => bans[index] || null);

    return (
        <div className={css.bans}>
            {dt}
            <span className={css.bansLabel}>Baneos</span>
            <div className={css.bansTrack}>
                {slots.map((ban, index) => {
                    const filled = Boolean(ban && ban.champion && ban.champion.name && ban.champion.squareImg);

                    return (
                        <React.Fragment key={index}>
                            <span className={cx(css.ban, { [css.banActivo]: Boolean(ban && ban.isActive) })}>
                                {filled
                                    ? <img className={css.banArte} src={ban.champion.squareImg} alt="" draggable="false" />
                                    : <i className={css.banVacioDot} />}
                                {filled ? <i className={css.banTacha} /> : null}
                                {ban && ban.locked ? <i className={css.banSello} /> : null}
                                {ban && ban.locked ? <i className={css.banOnda} /> : null}
                            </span>
                            {index === 2 ? <span className={css.banSpacer} /> : null}
                        </React.Fragment>
                    );
                })}
            </div>
        </div>
    );
};

export default React.memo(BanRow);
