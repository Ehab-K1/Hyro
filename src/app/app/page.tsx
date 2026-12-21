import { headers } from 'next/headers';
import { SHELL } from './shell';

export const dynamic = 'force-dynamic';

export default async function AppPage() {
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  return (
    <>
      <div dangerouslySetInnerHTML={{ __html: SHELL }} />
      <script nonce={nonce} src="/app/runtime.js" defer />
      <script nonce={nonce} src="/app/people.js" defer />
      <script nonce={nonce} src="/app/glance.js" defer />
      <script nonce={nonce} src="/app/hyro-ui.js" defer />
      <script nonce={nonce} dangerouslySetInnerHTML={{ __html: "if('serviceWorker' in navigator)addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}))" }} />
    </>
  );
}
