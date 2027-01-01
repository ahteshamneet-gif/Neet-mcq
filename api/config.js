// api/config.js
export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    supabaseUrl: process.env.SUPABASE_URL || '',
    supabaseAnonKey: process.env.SUPABASE_ANON_KEY || '',
    examDate: process.env.NEET_EXAM_DATE || '2027-05-02T14:00:00',
    appName: 'Neet Micro Learning'
  });
}
