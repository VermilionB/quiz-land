import { CircleCheckBig, Home, Trophy, User } from 'lucide-react';

export const NAVIGATION_ITEMS = [
  { id: 1, title: 'navigation.main', icon: Home, link: '/' },
  {
    id: 2,
    title: 'navigation.quizzes',
    icon: CircleCheckBig,
    link: '/quizzes',
  },
  {
    id: 3,
    title: 'navigation.leaderboard',
    icon: Trophy,
    link: '/leaderboard',
  },
  { id: 4, title: 'navigation.profile', icon: User, link: '/profile' },
];
