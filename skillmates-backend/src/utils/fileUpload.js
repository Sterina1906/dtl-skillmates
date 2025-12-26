// src/utils/fileUpload.js
const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

// Allowed file types
const ALLOWED_FILE_TYPES = {
  'application/pdf': 'pdf',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.ms-powerpoint': 'ppt',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
  'application/vnd.ms-excel': 'xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'text/plain': 'txt',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif'
};

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

const uploadFile = async (file, userId) => {
  try {
    const { originalname, mimetype, buffer } = file;

    // Validate file type
    if (!ALLOWED_FILE_TYPES[mimetype]) {
      throw new Error('File type not allowed');
    }

    // Validate file size
    if (buffer.length > MAX_FILE_SIZE) {
      throw new Error('File size exceeds 10MB limit');
    }

    // Generate unique filename
    const fileExt = ALLOWED_FILE_TYPES[mimetype];
    const fileName = `materials/${userId}/${Date.now()}.${fileExt}`;

    // Upload file to Supabase Storage
    const { data, error } = await supabase.storage
      .from('skillmates')
      .upload(fileName, buffer, {
        cacheControl: '3600',
        upsert: false,
        contentType: mimetype
      });

    if (error) {
      throw new Error(`Upload failed: ${error.message}`);
    }

    // Get public URL
    const { data: { publicUrl } } = supabase.storage
      .from('skillmates')
      .getPublicUrl(fileName);

    return {
      fileName,
      fileUrl: publicUrl,
      fileType: mimetype,
      fileSize: buffer.length
    };
  } catch (error) {
    throw new Error(`File upload error: ${error.message}`);
  }
};

const deleteFile = async (fileUrl) => {
  try {
    // Extract the file path from the URL
    const filePath = new URL(fileUrl).pathname.split('/').pop();
    const fileName = `materials/${filePath}`;

    const { error } = await supabase.storage
      .from('skillmates')
      .remove([fileName]);

    if (error) {
      throw new Error(`File deletion failed: ${error.message}`);
    }

    return true;
  } catch (error) {
    console.error('Error deleting file:', error);
    return false;
  }
};

module.exports = {
  uploadFile,
  deleteFile
};