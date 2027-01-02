import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map, switchMap, tap } from 'rxjs';
import { AuthResponse, User } from '../models/bmw.models';

const TOKEN_KEY = 'bmw_auth_token';
const USER_KEY = 'bmw_auth_user';
const API_URL = 'http://localhost:5000/api/auth';

function normalizeUser(raw: Partial<User> & { id?: string; _id?: string }): User {
  const resolvedId = String(raw.id || raw._id || '');
  return {
    id: resolvedId,
    _id: resolvedId,
    name: raw.name || '',
    email: raw.email || '',
    role: String(raw.role || '').toLowerCase() === 'admin' ? 'admin' : 'customer',
    phone: raw.phone || '',
    status: raw.status || 'Active',
  };
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);

  private readonly _token = signal<string | null>(this.readStoredToken());
  private readonly _user = signal<User | null>(this.readStoredUser());

  readonly token = this._token.asReadonly();
  readonly currentUser = this._user.asReadonly();
  readonly isLoggedIn = computed(() => Boolean(this._token() && this._user()));
  readonly isAdmin = computed(() => this.isLoggedIn() && this._user()?.role === 'admin');

  private readStoredToken(): string | null {
    try {
      return localStorage.getItem(TOKEN_KEY) || localStorage.getItem('token');
    } catch {
      return null;
    }
  }

  private readStoredUser(): User | null {
    try {
      const raw = localStorage.getItem(USER_KEY) || localStorage.getItem('user');
      if (!raw) return null;
      const user = normalizeUser(JSON.parse(raw));
      return user.id ? user : null;
    } catch {
      return null;
    }
  }

  private persistSession(token: string, rawUser: Partial<User>): User {
    const user = normalizeUser(rawUser);
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    this._token.set(token);
    this._user.set(user);
    return user;
  }

  login(email: string, password: string): Observable<AuthResponse> {
    return this.http
      .post<{ message?: string; token: string; user: Partial<User> }>(`${API_URL}/login`, {
        email,
        password,
      })
      .pipe(
        map((res) => {
          const user = this.persistSession(res.token, res.user);
          return { message: res.message, token: res.token, user };
        })
      );
  }

  // Existing MERN backend /register returns { message, user } without a token,
  // so chain login() automatically to establish an authenticated session.
  register(payload: {
    name: string;
    email: string;
    password: string;
    phone?: string;
  }): Observable<AuthResponse> {
    return this.http
      .post<{ message?: string; user: Partial<User> }>(`${API_URL}/register`, payload)
      .pipe(switchMap(() => this.login(payload.email, payload.password)));
  }

  refreshProfile(): Observable<User> {
    const id = this._user()?.id;
    if (!id) {
      throw new Error('No authenticated user found');
    }
    return this.http.get<Partial<User>>(`${API_URL}/profile/${id}`).pipe(
      map((raw) => {
        const user = normalizeUser(raw);
        localStorage.setItem(USER_KEY, JSON.stringify(user));
        this._user.set(user);
        return user;
      })
    );
  }

  updateProfile(payload: { name: string; phone: string }): Observable<{ message?: string; user: User }> {
    const id = this._user()?.id;
    return this.http
      .put<{ message?: string; user: Partial<User> }>(`${API_URL}/profile/${id}`, payload)
      .pipe(
        tap((res) => {
          const user = normalizeUser(res.user);
          localStorage.setItem(USER_KEY, JSON.stringify(user));
          this._user.set(user);
        }),
        map((res) => ({ message: res.message, user: normalizeUser(res.user) }))
      );
  }

  logout(): void {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    this._token.set(null);
    this._user.set(null);
  }
}
