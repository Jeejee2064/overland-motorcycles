'use client'
import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import Image from 'next/image';
import { useTranslations, useLocale } from 'next-intl';
import { shopWhatsappLink } from '@/lib/whatsapp';
import { MapPin, Clock, Mail, Phone, Send, Instagram, Facebook, CheckCircle, X } from 'lucide-react';

import Navigation from '../../../components/Navigation';
import Footer from '../../../components/Footer';
import ButtonPrimary from '../../../components/ButtonPrimary';
import { createMessage } from '@/lib/supabase/messages';

const ContactPage = () => {
  const t = useTranslations('ContactPage');
  const locale = useLocale();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    message: ''
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (isSubmitting) return;
    setIsSubmitting(true);

    try {
      // Save to Supabase database
      await createMessage({
        name: formData.name,
        email: formData.email,
        phone: formData.phone,
        message: formData.message
      });

      console.log('Message saved to database successfully');
      
      // Show success message
      setShowSuccess(true);
      
      // Reset form
      setFormData({
        name: '',
        email: '',
        phone: '',
        message: ''
      });

      // Notify the admin by email (our own API, via Resend) - non-blocking
      fetch('/api/contact-notification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formData.name,
          email: formData.email,
          phone: formData.phone,
          message: formData.message
        })
      }).catch(err => console.log('Contact notification failed:', err));

    } catch (error) {
      console.error('Message error:', error);
      alert('There was an error sending your message. Please try again or contact us directly at overlandmotorcycles@gmail.com');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
  };

  return (
    <div className="min-h-screen overflow-x-hidden">
      <Navigation />

      <AnimatePresence>
        {showSuccess && (
          <motion.div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm px-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowSuccess(false)}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden text-center"
              initial={{ scale: 0.9, y: 20, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.9, y: 20, opacity: 0 }}
              transition={{ type: 'spring', damping: 22, stiffness: 300 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="h-2 bg-gradient-to-r from-yellow-400 to-yellow-500" />
              <button
                onClick={() => setShowSuccess(false)}
                aria-label={t('close')}
                className="absolute top-4 right-4 text-gray-400 hover:text-gray-700 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
              <div className="px-8 py-10">
                <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-yellow-100">
                  <CheckCircle className="h-10 w-10 text-yellow-500" />
                </div>
                <h3 className="text-2xl font-bold text-gray-900 mb-3">{t('successTitle')}</h3>
                <p className="text-gray-600 mb-8">{t('successText')}</p>
                <button
                  onClick={() => setShowSuccess(false)}
                  className="px-8 py-3 bg-gradient-to-br from-yellow-400 to-yellow-500 text-gray-900 font-bold rounded-full shadow-lg transition-transform duration-200 hover:scale-105 active:scale-95"
                >
                  {t('close')}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>


      {/* Contact Information & Form */}
      <section className="py-20 bg-white mt-8">
        <div className="max-w-7xl mx-auto px-4">
          <div className="grid lg:grid-cols-2 gap-16">

            {/* Contact Info */}
            <motion.div
              initial={{ opacity: 0, x: -50 }}
              whileInView={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.8 }}
              className="space-y-8"
            >
              <div>
                <h2 className="text-4xl font-bold text-gray-900 mb-8">
                  {t('getInTouch')}
                </h2>
            
              </div>

              {/* Location */}
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 bg-yellow-400/20 rounded-full flex items-center justify-center flex-shrink-0">
                  <MapPin size={24} className="text-gray-900" />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-gray-900 mb-2">{t('location')}</h3>
                  <p className="text-gray-600 whitespace-pre-line">
                    {t('address')}
                  </p>
                  <p className="text-gray-600 mt-2">
                    {t('coronadoNote')}
                  </p>
                </div>
              </div>

              {/* Hours */}
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 bg-yellow-400/20 rounded-full flex items-center justify-center flex-shrink-0">
                  <Clock size={24} className="text-gray-900" />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-gray-900 mb-2">{t('hours')}</h3>
                  <div className="space-y-2 text-gray-600">
                    <div>
                      <p className="font-semibold">{t('weekdays')}</p>
                      <p>{t('weekdayHours')}</p>
                    </div>
                    <div>
                      <p className="font-semibold">{t('weekend')}</p>
                      <p>{t('weekendHours')}</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Email */}
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 bg-yellow-400/20 rounded-full flex items-center justify-center flex-shrink-0">
                  <Mail size={24} className="text-gray-900" />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-gray-900 mb-2">Email</h3>
                  <a href="mailto:overlandmotorcycles@gmail.com" className="text-gray-600 hover:text-yellow-400 transition-colors">
                    overlandmotorcycles@gmail.com
                  </a>
                </div>
              </div>

              {/* Phone */}
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 bg-yellow-400/20 rounded-full flex items-center justify-center flex-shrink-0">
                  <Phone size={24} className="text-gray-900" />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-gray-900 mb-2">Phone</h3>
                  <a href={shopWhatsappLink(locale)} className="text-gray-600 hover:text-yellow-400 transition-colors">
                    +507 6805-1100
                  </a>
                </div>
              </div>

              {/* Social Media */}
              <div>
                <h3 className="text-xl font-bold text-gray-900 mb-4">{t('followUs')}</h3>
                <div className="flex gap-4">
                  <a
                    href="https://www.instagram.com/overlandmotorcycles/"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Instagram"
                    className="w-12 h-12 bg-gray-100 rounded-full flex items-center justify-center hover:bg-yellow-400 transition-colors"
                  >
                    <Instagram size={24} className="text-gray-900" aria-hidden="true" />
                  </a>
                  <a
                    href="https://www.facebook.com/profile.php?id=61573828461831"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Facebook"
                    className="w-12 h-12 bg-gray-100 rounded-full flex items-center justify-center hover:bg-yellow-400 transition-colors"
                  >
                    <Facebook size={24} className="text-gray-900" aria-hidden="true" />
                  </a>
                </div>
              </div>
            </motion.div>

            {/* Contact Form */}
            <motion.div
              initial={{ opacity: 0, x: 50 }}
              whileInView={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.8 }}
            >
              <div className="bg-gray-50 p-8 rounded-3xl border border-gray-200">
                <h3 className="text-3xl font-bold text-gray-900 mb-6">
                  {t('sendMessage')}
                </h3>

                <form onSubmit={handleSubmit} className="space-y-6">
                  {/* Name */}
                  <div>
                    <label htmlFor="name" className="block text-sm font-semibold text-gray-900 mb-2">
                      {t('name')}
                    </label>
                    <input
                      type="text"
                      id="name"
                      name="name"
                      autoComplete="name"
                      value={formData.name}
                      onChange={handleChange}
                      required
                      className="w-full px-4 py-3 rounded-xl border border-gray-300 focus:border-yellow-400 focus:ring-2 focus:ring-yellow-400/20 outline-none transition"
                      placeholder="John Doe"
                    />
                  </div>

                  {/* Email */}
                  <div>
                    <label htmlFor="email" className="block text-sm font-semibold text-gray-900 mb-2">
                      {t('email')}
                    </label>
                    <input
                      type="email"
                      id="email"
                      name="email"
                      autoComplete="email"
                      value={formData.email}
                      onChange={handleChange}
                      required
                      className="w-full px-4 py-3 rounded-xl border border-gray-300 focus:border-yellow-400 focus:ring-2 focus:ring-yellow-400/20 outline-none transition"
                      placeholder="john@example.com"
                    />
                  </div>

                  {/* Phone */}
                  <div>
                    <label htmlFor="phone" className="block text-sm font-semibold text-gray-900 mb-2">
                      {t('phone')}
                    </label>
                    <input
                      type="tel"
                      id="phone"
                      name="phone"
                      autoComplete="tel"
                      value={formData.phone}
                      onChange={handleChange}
                      className="w-full px-4 py-3 rounded-xl border border-gray-300 focus:border-yellow-400 focus:ring-2 focus:ring-yellow-400/20 outline-none transition"
                      placeholder="+507 6805-1100"
                    />
                  </div>

                  {/* Message */}
                  <div>
                    <label htmlFor="message" className="block text-sm font-semibold text-gray-900 mb-2">
                      {t('message')}
                    </label>
                    <textarea
                      id="message"
                      name="message"
                      value={formData.message}
                      onChange={handleChange}
                      required
                      rows={6}
                      className="w-full px-4 py-3 rounded-xl border border-gray-300 focus:border-yellow-400 focus:ring-2 focus:ring-yellow-400/20 outline-none transition resize-none"
                      placeholder={t('messagePlaceholder')}
                    />
                  </div>

                  {/* Submit Button */}
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className={`w-full px-8 py-4 bg-gray-900 text-white font-semibold rounded-full hover:bg-gray-800 transition duration-300 shadow-lg hover:shadow-xl flex items-center justify-center gap-2 ${
                      isSubmitting ? 'opacity-50 cursor-not-allowed' : ''
                    }`}
                  >
                    <Send size={20} />
                    {isSubmitting ? 'Sending...' : t('submit')}
                  </button>
                </form>

              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Map Section */}
      <section className="py-20 bg-background">
        <div className="max-w-7xl mx-auto px-4">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8 }}
            className="rounded-3xl overflow-hidden shadow-2xl"
          >
   <iframe
      src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3587.1038012143595!2d-79.541778524982!3d8.954117091104239!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x8faca9378280e6e9%3A0xf3d067acdd739d29!2sOverland%20motorcycles!5e1!3m2!1sfr!2spa!4v1768163740485!5m2!1sfr!2spa"
      width="100%"
      height="500"
      style={{ border: 0 }}
      allowFullScreen
      loading="lazy"
      referrerPolicy="no-referrer-when-downgrade"
      title={t('mapTitle')}
    />
          </motion.div>
        </div>
      </section>

      <Footer />
    </div>
  );
};

export default ContactPage;