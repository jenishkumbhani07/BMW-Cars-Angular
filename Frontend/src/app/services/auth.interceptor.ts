import { HttpInterceptorFn } from '@angular/common/http';

const API_ORIGIN = 'http://localhost:5000';
const TOKEN_KEY = 'bmw_auth_token';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (req.url.startsWith(API_ORIGIN)) {
    const token = localStorage.getItem(TOKEN_KEY) || localStorage.getItem('token');
    if (token) {
      const cloned = req.clone({
        setHeaders: { Authorization: `Bearer ${token}` },
      });
      return next(cloned);
    }
  }
  return next(req);
};
