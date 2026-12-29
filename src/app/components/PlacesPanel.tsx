import { useMemo } from 'react';
import type { Dataset } from '@/shared/types';
import {
  MAX_LOCATION_NAME_RAW,
  rawLocationNameFor,
  type LocationNameOverrides,
} from '../state/locationNames';

interface Props {
  dataset: Dataset;
  overrides: LocationNameOverrides;
  onRename: (locationId: number, name: string) => void;
}

/**
 * Places table: shows every location sorted alphabetically with its export
 * name, and lets any place be renamed for the video.
 */
export const PlacesPanel: React.FC<Props> = ({ dataset, overrides, onRename }) => {
  const places = useMemo(() => {
    return [...dataset.locationsById.values()]
      .map((loc) => ({
        id: loc.id,
        name: loc.name.trim() || 'Unknown place',
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [dataset.locationsById]);

  return (
    <section className="panel">
      <h2>Places</h2>
      <p className="panel-note">
        The video says these names. Type a different one to use it instead. Things in brackets are shown as secondary text.
      </p>
      {places.length === 0 ? (
        <p className="empty">No places found in this export.</p>
      ) : (
        <div className="game-times-wrap">
          <table className="game-times">
            <thead>
              <tr>
                <th>Place</th>
                <th>Video name</th>
              </tr>
            </thead>
            <tbody>
              {places.map((place) => {
                const value = rawLocationNameFor(overrides, place.id);
                const edited = value.length > 0;
                return (
                  <tr key={place.id}>
                    <td className="game-time-name" title={place.name}>
                      {place.name}
                    </td>
                    <td>
                      <div className="game-time-cell">
                        <input
                          className="place-rename"
                          type="text"
                          value={value}
                          maxLength={MAX_LOCATION_NAME_RAW}
                          placeholder={place.name}
                          aria-label={`Name to show in the video instead of ${place.name}`}
                          onChange={(e) => onRename(place.id, e.target.value)}
                        />
                        {edited && (
                          <button
                            type="button"
                            className="game-time-reset"
                            onClick={() => onRename(place.id, '')}
                            title="Reset to default name"
                          >
                            Reset
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
