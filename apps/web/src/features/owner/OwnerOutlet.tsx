import { Outlet } from 'react-router';
import { useAuth } from '../auth/context';
export default function OwnerOutlet() {
  const { state } = useAuth();
  return <Outlet key={state.status === 'authenticated' ? state.user.id : 'anonymous'} />;
}
