#!/bin/bash
# Start the Advisory Dashboard dev server using Node.js in this project.

export PATH="/Users/ahmedmaher/Documents/Projects/SOR/node/bin:$PATH"
cd /Users/ahmedmaher/Documents/Projects/SOR/D

if ! command -v npm &>/dev/null; then
  echo "npm not found. Make sure Node is in this project (SOR/node)."
  exit 1
fi

echo "Starting dev server..."
npm run dev
