# Use lightweight Node.js image
FROM node:20-alpine

# Set working directory
WORKDIR /app

# Copy package data
COPY package.json ./

# Install production dependencies
RUN npm install --production

# Copy source code
COPY index.js ./

# Copy Vertex AI Service Account key
COPY gen-lang-client-0781879333-af8c274d8376.json ./

# Set Google Application Credentials to the service account key file
ENV GOOGLE_APPLICATION_CREDENTIALS=/app/gen-lang-client-0781879333-af8c274d8376.json

# Expose port (Cloud Run defaults to 8080)
EXPOSE 8080

# Run the server
CMD ["node", "index.js"]
