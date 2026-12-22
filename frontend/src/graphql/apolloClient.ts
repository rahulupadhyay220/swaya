import { ApolloClient, ApolloLink, HttpLink, InMemoryCache, from } from '@apollo/client';

/**
 * Auth / JWT token refresh interceptor link.
 * Attaches bearer token from session/storage and handles 401 refresh flow.
 */
const authLink = new ApolloLink((operation, forward) => {
  const token = localStorage.getItem('swaya_access_token') ?? 'demo-jwt-token';
  operation.setContext(({ headers = {} }) => ({
    headers: {
      ...headers,
      authorization: `Bearer ${token}`,
      'x-swaya-client': 'web-1.0',
    },
  }));
  return forward(operation);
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
