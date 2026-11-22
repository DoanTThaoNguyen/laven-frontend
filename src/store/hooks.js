// Hook tiện dụng bọc useSelector/useDispatch – component chỉ cần:
//   const { user, login, logout } = useAuth();
//   const cart = useCart();   cart.lines, cart.count, cart.add(item)…
//   const toast = useToast(); toast.success('…')
import { useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { login, logout, fetchMe, setUser } from './authSlice.js';
import { fetchCart, addToCart, updateCartItem, removeCartItems, selectCartCount } from './cartSlice.js';
import { showToast } from './toastSlice.js';

export function useAuth() {
  const dispatch = useDispatch();
  const user = useSelector((s) => s.auth.user);
  return useMemo(() => ({
    user,
    isCustomer: user?.role === 'CUSTOMER',
    isStaff: user?.role === 'STAFF' || user?.role === 'ADMIN',
    isAdmin: user?.role === 'ADMIN',
    login: (email, password) => dispatch(login({ email, password })).unwrap(),
    logout: () => dispatch(logout()).unwrap(),
    refreshMe: () => dispatch(fetchMe()).unwrap(),
    setUser: (u) => dispatch(setUser(u)),
  }), [user, dispatch]);
}

export function useCart() {
  const dispatch = useDispatch();
  const lines = useSelector((s) => s.cart.lines);
  const loading = useSelector((s) => s.cart.loading);
  const error = useSelector((s) => s.cart.error);
  const count = useSelector(selectCartCount);
  return useMemo(() => ({
    lines,
    loading,
    error,
    count,
    reload: () => dispatch(fetchCart()).unwrap(),
    add: (item) => dispatch(addToCart(item)).unwrap(),
    update: (item) => dispatch(updateCartItem(item)).unwrap(),
    remove: (keys) => dispatch(removeCartItems(keys)).unwrap(),
  }), [lines, count, loading, error, dispatch]);
}

export function useToast() {
  const dispatch = useDispatch();
  return useMemo(() => ({
    success: (m) => dispatch(showToast(m, 'success')),
    error: (m) => dispatch(showToast(m, 'error')),
    info: (m) => dispatch(showToast(m, 'info')),
  }), [dispatch]);
}
