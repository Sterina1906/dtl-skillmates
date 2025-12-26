const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const {
  SUPABASE_URL,
  SUPABASE_ANON_KEY,
  SUPABASE_SERVICE_ROLE_KEY,
  NODE_ENV = 'development'
} = process.env;

// Validate required environment variables
const requiredVars = {
  SUPABASE_URL,
  SUPABASE_ANON_KEY,
  SUPABASE_SERVICE_ROLE_KEY
};

for (const [key, value] of Object.entries(requiredVars)) {
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
}

// Configure default options
const defaultOptions = {
  auth: {
    autoRefreshToken: true,
    persistSession: false,
    detectSessionInUrl: false,
    storageKey: 'sb-auth-token'
  },
  global: {
    headers: {
      'X-Client-Info': 'skillmates-backend'
    }
  }
};

// Create clients with proper typing
const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  ...defaultOptions,
  auth: {
    ...defaultOptions.auth,
    autoConfirmEmail: NODE_ENV !== 'production',
    flowType: 'pkce'
  }
});

const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  ...defaultOptions,
  auth: {
    ...defaultOptions.auth,
    autoRefreshToken: false,
    persistSession: false
  }
});

// Connection test with retry and backoff
const testConnection = async (maxRetries = 3, initialDelay = 1000) => {
  let attempt = 0;
  let delay = initialDelay;

  while (attempt < maxRetries) {
    attempt++;
    try {
      console.log(`🔍 Testing Supabase connection (attempt ${attempt}/${maxRetries})...`);
      
      // Test auth connection
      const { data: { session }, error: authError } = await supabase.auth.getSession();
      if (authError) throw authError;

      // Test database connection
      const { error: dbError } = await supabase
        .from('users')
        .select('*', { count: 'exact', head: true })
        .limit(1);
      if (dbError) throw dbError;

      console.log('✅ Successfully connected to Supabase');
      return true;

    } catch (error) {
      console.error(`❌ Connection attempt ${attempt} failed:`, error.message);
      
      if (attempt === maxRetries) {
        console.error('❌ Max retries reached. Supabase connection failed.');
        return false;
      }

      // Exponential backoff
      const backoff = Math.min(delay * 2, 30000); // Max 30s delay
      console.log(`⏳ Retrying in ${backoff}ms...`);
      await new Promise(resolve => setTimeout(resolve, backoff));
      delay = backoff;
    }
  }
  return false;
};

// Auto-test connection in non-test environments
if (NODE_ENV !== 'test') {
  testConnection().then(success => {
    if (!success) {
      console.warn('⚠️  Supabase connection test failed. The application may not function correctly.');
    }
  }).catch(error => {
    console.error('❌ Error during Supabase connection test:', error.message);
  });
}

module.exports = {
  supabase,
  supabaseAdmin,
  testConnection
};