import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../utils/api';

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [user, setUser] = useState(null);
  const [companies, setCompanies] = useState([]);
  const [currentCompany, setCurrentCompany] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('token');
    const savedCompany = localStorage.getItem('currentCompany');
    if (token) {
      api.get('/auth/me')
        .then(data => {
          setUser(data.user);
          setCompanies(data.companies);
          if (data.companies.length > 0) {
            const saved = savedCompany ? data.companies.find(c => c.id === parseInt(savedCompany)) : null;
            setCurrentCompany(saved || data.companies[0]);
          }
        })
        .catch(() => localStorage.removeItem('token'))
        .finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, []);

  const login = useCallback(async (username, password) => {
    const data = await api.post('/auth/login', { username, password });
    localStorage.setItem('token', data.token);
    setUser(data.user);
    setCompanies(data.companies);
    if (data.companies.length > 0) {
      setCurrentCompany(data.companies[0]);
      localStorage.setItem('currentCompany', data.companies[0].id);
    }
    return data;
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem('token');
    localStorage.removeItem('currentCompany');
    setUser(null);
    setCompanies([]);
    setCurrentCompany(null);
  }, []);

  const switchCompany = useCallback((company) => {
    setCurrentCompany(company);
    localStorage.setItem('currentCompany', company.id);
  }, []);

  const refreshCompanies = useCallback(async () => {
    const data = await api.get('/auth/me');
    setCompanies(data.companies);
    return data.companies;
  }, []);

  return (
    <AppContext.Provider value={{
      user, companies, currentCompany, loading, sidebarOpen,
      login, logout, switchCompany, refreshCompanies, setSidebarOpen, setCurrentCompany
    }}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
