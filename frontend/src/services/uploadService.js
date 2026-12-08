import api from "./api";

export const uploadImage = async (file) => {
  const formData = new FormData();
  formData.append("file", file);

  // Let Axios/the browser add the multipart boundary; setting Content-Type
  // manually can leave Busboy unable to parse the upload on the API.
  const { data } = await api.post("/uploads/image", formData);

  return data.data;
};

export const uploadDocument = async (file) => {
  const formData = new FormData();
  formData.append("file", file);

  // The generated boundary is required by the backend's Busboy parser.
  const { data } = await api.post("/uploads/document", formData);

  return data.data;
};
