# Google sign-in setup

Google sign-in is implemented with Google Identity Services. To enable it locally:

1. Create a **Web application** OAuth client in Google Cloud Console.
2. Add both `http://localhost` and `http://localhost:5173` to the client's authorized JavaScript origins.
3. Copy the client ID into `frontend/.env` as `VITE_GOOGLE_CLIENT_ID` and `backend/.env` as `GOOGLE_CLIENT_ID`. The same client ID is used in both places; keep the secret files out of source control.
4. Restart the Vite and Django development servers.

The frontend receives Google's ID credential. Django validates it with Google's token information endpoint, checks the audience and verified email, then creates or signs in the matching customer account.
