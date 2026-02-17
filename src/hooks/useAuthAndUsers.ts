import { useState, useCallback, useEffect } from 'react';
import { User } from '../types/User';
import { auth, db, collection, getDocs } from '../services/firebaseConfig';

export const useAuthAndUsers = () => {
  const [users, setUsers] = useState<User[]>([]);
  const [userRole, setUserRole] = useState<string | null>(null);

  const fetchUsers = useCallback(async () => {
    try {
      const querySnapshot = await getDocs(collection(db, 'usuarios'));
      const usersData = querySnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      })) as User[];
      setUsers(usersData);
    } catch (error) {
      console.error('Error fetching users:', error);
    }
  }, []);

  const fetchUserRole = useCallback(async () => {
    try {
      const user = auth.currentUser;
      if (user) {
        const idTokenResult = await user.getIdTokenResult();
        const role = idTokenResult.claims.role as string | undefined;
        setUserRole(role || null);
      } else {
        setUserRole(null);
      }
    } catch (error) {
      console.error('Error fetching user role:', error);
      setUserRole(null);
    }
  }, []);

  useEffect(() => {
    fetchUsers();
    fetchUserRole();
  }, [fetchUsers, fetchUserRole]);

  return { users, userRole };
};