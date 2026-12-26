import { ApolloClient, HttpLink, InMemoryCache, from } from '@apollo/client';
import { setContext } from '@apollo/client/link/context';
import { getStoredToken } from '@/lib/apiClient';

/**
 * Auth link middleware: attaches the stored JWT Bearer token on every outgoing GraphQL request.
 */
const authLink = setContext((_, { headers }) => {
  const token = getStoredToken();
  return {
    headers: {
      ...headers,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      'x-swaya-client': 'web-1.0',
    },
  };
});

const httpLink = new HttpLink({
  uri: '/graphql',
});

export const apolloClient = new ApolloClient({
  link: from([authLink, httpLink]),
  cache: new InMemoryCache({
    typePolicies: {
      User: {
        keyFields: ['id'],
      },
      Post: {
        keyFields: ['id'],
      },
      Story: {
        keyFields: ['id'],
      },
      Comment: {
        keyFields: ['id'],
      },
      Query: {
        fields: {
          feed: {
            keyArgs: false,
            merge(existing = [], incoming = []) {
              const map = new Map<string, unknown>();
              for (const item of existing) {
                map.set((item as { __ref?: string }).__ref ?? JSON.stringify(item), item);
              }
              for (const item of incoming) {
                map.set((item as { __ref?: string }).__ref ?? JSON.stringify(item), item);
              }
              return Array.from(map.values());
            },
          },
        },
      },
    },
  }),
});
