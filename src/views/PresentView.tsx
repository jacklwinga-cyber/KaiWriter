/** /present/:id — KaiPresent's editor, loaded only when a presentation is opened. */
import { useParams } from 'react-router-dom';
import { PresentStudio } from '../components/present/PresentStudio';

export function PresentView() {
  const { id = '' } = useParams();
  return <PresentStudio key={id} presentationId={id} />;
}
