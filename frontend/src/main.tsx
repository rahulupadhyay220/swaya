import React from 'react';
import ReactDOM from 'react-dom/client';
import { Provider } from 'react-redux';
import { PersistGate } from 'redux-persist/integration/react';
import { ApolloProvider } from '@apollo/client';
import { persistor, store } from '@/store';
import { apolloClient } from '@/graphql/apolloClient';
import { FeatureFlagProvider } from '@/lib/featureFlags';
import { initWebVitals } from '@/lib/telemetry';
import '@/lib/i18n';
import './index.css';
import App from './App';

async function enableMocking() {
  if (typeof window === 'undefined') return;
  if (import.meta.env.VITE_USE_MOCKS !== 'true') return;
  try {
    const { worker } = await import('@/mocks/browser');
    await worker.start({
      onUnhandledRequest: 'bypass',
      quiet: true,
    });
  } catch (err) {
    console.warn('[SWAYA] MSW worker initialization skipped:', err);
  }
}

void enableMocking().then(() => {
  initWebVitals();
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <Provider store={store}>
        <PersistGate loading={null} persistor={persistor}>
          <ApolloProvider client={apolloClient}>
            <FeatureFlagProvider>
              <App />
            </FeatureFlagProvider>
          </ApolloProvider>
        </PersistGate>
      </Provider>
    </React.StrictMode>
  );
});
