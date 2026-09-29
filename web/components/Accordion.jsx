'use client';

import { useId, useState } from 'react';
import Icon from './Icon';

export default function Accordion({ items = [], openFirst = false }) {
  const id = useId();
  const [open, setOpen] = useState(openFirst ? 0 : -1);

  return (
    <div className="accordion">
      {items.map((item, i) => {
        const expanded = open === i;
        return (
          <div className="accordion__item" key={`${id}-${i}`}>
            <h3 style={{ margin: 0 }}>
              <button
                type="button"
                className="accordion__trigger"
                aria-expanded={expanded}
                aria-controls={`${id}-panel-${i}`}
                id={`${id}-trigger-${i}`}
                onClick={() => setOpen(expanded ? -1 : i)}
              >
                {item.q}
                <Icon name="plus" size={20} />
              </button>
            </h3>
            <div
              className="accordion__panel"
              id={`${id}-panel-${i}`}
              role="region"
              aria-labelledby={`${id}-trigger-${i}`}
              hidden={!expanded}
            >
              <p>{item.a}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
