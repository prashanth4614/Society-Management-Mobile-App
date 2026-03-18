import { Redirect } from 'expo-router';
import { useAuth } from '../src/providers/AuthProvider';
import { useSociety } from '../src/providers/SocietyProvider';
import { LoadingScreen } from '../src/components/common/LoadingScreen';

export default function Index() {
  const { session, isLoading: authLoading } = useAuth();
  const { memberships, isLoading: societyLoading } = useSociety();

  if (authLoading || societyLoading) return <LoadingScreen message="Starting app..." />;
  if (!session) return <Redirect href="/(auth)/login" />;
  if (memberships.length === 0) return <Redirect href="/(setup)/society-info" />;
  return <Redirect href="/(main)/(dashboard)" />;
}
