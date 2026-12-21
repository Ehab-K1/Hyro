import Onboarding from './Onboarding';
import { Brand } from '@/components/Brand';

export const dynamic = 'force-dynamic';
export default function Page() {
  return <main className="gate" style={{ alignItems: 'start' }}><div style={{ width: '100%', maxWidth: 760 }}><div style={{ margin: '0 0 14px' }}><Brand /></div><Onboarding /></div></main>;
}
