import { Layout } from './components/Layout';
import { useRoute } from './store/router';
import { Dashboard } from './pages/Dashboard';
import { Patients } from './pages/Patients';
import { Foods } from './pages/Foods';
import { PatientShell } from './pages/patient/PatientShell';
import { PatientPreview } from './pages/patient/PatientPreview';

export function App() {
  const route = useRoute();

  // A visão do paciente é um documento à parte, sem o menu do consultório.
  if (route.name === 'preview') return <PatientPreview id={route.id} />;

  return (
    <Layout route={route}>
      {route.name === 'dashboard' && <Dashboard />}
      {route.name === 'patients' && <Patients />}
      {route.name === 'foods' && <Foods />}
      {route.name === 'patient' && <PatientShell key={route.id} id={route.id} tab={route.tab} />}
    </Layout>
  );
}
