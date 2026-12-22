import { useEffect, useState } from 'react';
import { getJson } from '../api/client.js';
import { CapabilityCard } from './CapabilityCard.js';

type Workout = { title: string; focus?: string; minutes?: number; difficulty?: string; reason?: string };

export default function Workouts() {
  const [suggestions, setSuggestions] = useState<Workout[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    getJson<{ suggestions: Workout[] }>('/api/workouts/suggestions/mona@example.com')
      .then((data) => setSuggestions(data.suggestions))
      .catch((requestError: unknown) => setError(requestError instanceof Error ? requestError.message : 'Unable to load workout suggestions'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <CapabilityCard title="Workout suggestions" description="Recommend workouts from activity patterns." loading={loading} error={error}>
      {suggestions.length === 0 ? (
        <p>No workout suggestions available.</p>
      ) : (
        <ul className="list-group">
          {suggestions.map((workout, index) => (
            <li className="list-group-item" key={`${workout.title}-${index}`}>
              <strong>{workout.title}</strong>
              {workout.reason ? ` - ${workout.reason}` : ''}
              {workout.focus ? ` (${workout.focus})` : ''}
            </li>
          ))}
        </ul>
      )}
    </CapabilityCard>
  );
}
