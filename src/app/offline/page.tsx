import { Brand } from '@/components/Brand';

export default function Offline() {
  return (
    <main className="gate">
      <div className="box">
        <Brand />
        <h1>You’re offline</h1>
        <p className="lede">Reconnect to see your queue. Your saved applications are on the server.</p>
        <a className="btn pri" href="/app">Try again</a>
      </div>
    </main>
  );
}
