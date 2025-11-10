import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = "https://ahvsldvzvyprxxoxuxxp.supabase.co";
const SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFodnNsZHZ6dnlwcnh4b3h1eHhwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjIwNTMwMjUsImV4cCI6MjA3NzYyOTAyNX0.ClksEL-A7eGxHTPwSeYGon8_otAixSceM3SoQszh3PU";

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

export default supabase;
