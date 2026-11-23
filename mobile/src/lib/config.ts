/**
 * Public configuration — the same project as the website.
 *
 * The anon key is a browser/app key: it only grants what Row Level Security
 * allows. Never put the service-role key or any secret here.
 */
export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://bqcvittywmifvpbhztnw.supabase.co';
export const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJxY3ZpdHR5d21pZnZwYmh6dG53Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTUwNzIxMDksImV4cCI6MjExMDY0ODEwOX0.insnPA9682Vql9xlOeT18TNGUAt44J6XaqiovfeJB_M';
/** The public website — share links, receipts and campaign pages point here. */
export const SITE = 'https://fiqigroup.org';
/**
 * Google's *Web* OAuth client ID — the same one Supabase's Google provider
 * uses. It is public (it appears in every Google sign-in link). Native
 * sign-in asks Google for an ID token for this client, then hands it to
 * Supabase.
 */
export const GOOGLE_WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ||
  '678020953107-9rr347ak3od2rt05das1d2lhpqveoue8.apps.googleusercontent.com';
