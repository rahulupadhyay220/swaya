import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

const resources = {
  en: {
    translation: {
      nav: {
        home: 'Home',
        search: 'Search',
        reels: 'Reels',
        messages: 'Messages',
        notifications: 'Notifications',
        create: 'Create',
        profile: 'Profile',
        settings: 'Settings',
      },
      feed: {
        newPosts: 'New Posts',
        suggestedForYou: 'Suggested for you',
        seeAll: 'See All',
        follow: 'Follow',
        following: 'Following',
        likes: '{{count}} likes',
        viewAllComments: 'View all {{count}} comments',
        addComment: 'Add a comment...',
        post: 'Post',
        more: 'more',
      },
      create: {
        title: 'Create new post',
        selectMedia: 'Select photo or video',
        aspectRatio: 'Aspect ratio',
        captionPlaceholder: 'Write a caption...',
        share: 'Share',
        uploading: 'Uploading...',
      },
      settings: {
        title: 'Settings',
        appearance: 'Appearance',
        darkMode: 'Dark Mode',
        language: 'Language & RTL',
        english: 'English (LTR)',
        arabic: 'العربية (RTL)',
        telemetry: 'Performance & Offline Cache',
      },
    },
  },
  ar: {
    translation: {
      nav: {
        home: 'الرئيسية',
        search: 'بحث',
        reels: 'ريلز',
        messages: 'الرسائل',
        notifications: 'الإشعارات',
        create: 'إنشاء',
        profile: 'الملف الشخصي',
        settings: 'الإعدادات',
      },
      feed: {
        newPosts: 'منشورات جديدة',
        suggestedForYou: 'مقترح لك',
        seeAll: 'عرض الكل',
        follow: 'متابعة',
        following: 'متابَع',
        likes: '{{count}} إعجاب',
        viewAllComments: 'عرض كل التعليقات ({{count}})',
        addComment: 'أضف تعليقاً...',
        post: 'نشر',
        more: 'المزيد',
      },
      create: {
        title: 'إنشاء منشور جديد',
        selectMedia: 'اختر صورة أو فيديو',
        aspectRatio: 'نسبة العرض',
        captionPlaceholder: 'اكتب تعليقاً...',
        share: 'مشاركة',
        uploading: 'جارٍ الرفع...',
      },
      settings: {
        title: 'الإعدادات',
        appearance: 'المظهر',
        darkMode: 'الوضع الداكن',
        language: 'اللغة والاتجاه',
        english: 'English (LTR)',
        arabic: 'العربية (RTL)',
        telemetry: 'الأداء والتخزين المؤقت',
      },
    },
  },
};

void i18n.use(initReactI18next).init({
  resources,
  lng: 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});

export default i18n;
