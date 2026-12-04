import { useEffect, useRef } from 'react';
import { dayOf, hourOfDay, type LogEntry } from '../world/types';

/** The chronicle of the journey, newest at the bottom. */
export function TravelLog({ log }: { log: LogEntry[] }) {
  const end = useRef<HTMLDivElement>(null);
  const last = log[log.length - 1]?.id;
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [last]);
  const shown = log.slice(-120);
  let lastDay = -1;
  return (
    <div className="ow-log sheet">
      <h4>Chronicle</h4>
      <div className="ow-log-body">
        {shown.map((e) => {
          const day = dayOf(e.time);
          const head = day !== lastDay;
          lastDay = day;
          return (
            <div key={e.id}>
              {head && <div className="ow-log-day">Day {day}</div>}
              <div className={`ow-log-entry ow-tone-${e.tone}`}>
                <span className="ow-log-time">{String(Math.floor(hourOfDay(e.time))).padStart(2, '0')}:00</span> {e.text}
              </div>
            </div>
          );
        })}
        <div ref={end} />
      </div>
    </div>
  );
}
