import 'server-only';
import { google } from 'googleapis';

export async function getGoogleAccessToken(refreshToken: string) {
  try {
    if (!refreshToken) {
      throw new Error('invalid refresh token');
    }

    const oauth2Client = new google.auth.OAuth2(
      process.env.AUTH_GOOGLE_ID,
      process.env.AUTH_GOOGLE_SECRET,
      process.env.AUTH_GOOGLE_REDIRECT_URI,
    );

    oauth2Client.setCredentials({
      refresh_token: refreshToken,
    });

    const { token } = await oauth2Client.getAccessToken();

    if (!token) {
      throw new Error('Failed to refresh Google access token');
    }

    return token;
  } catch (error) {
    console.error('Error getting access token', error);

    // Type guard for axios-style errors from googleapis
    if (
      error &&
      typeof error === 'object' &&
      'response' in error &&
      error.response &&
      typeof error.response === 'object' &&
      'data' in error.response &&
      error.response.data &&
      typeof error.response.data === 'object' &&
      'error' in error.response.data &&
      error.response.data.error === 'invalid_grant'
    ) {
      // This means the refresh token is invalid/expired
      throw new Error('REAUTH_REQUIRED');
    }

    throw error; // Re-throw instead of returning false
  }
}
