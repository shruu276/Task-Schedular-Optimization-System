import uvicorn
import sys
import os

# Add the 'src' directory to the Python path to resolve imports correctly
sys.path.append(os.path.join(os.path.dirname(__file__), "src"))

if __name__ == "__main__":
    print("Starting Task Scheduler Optimization API Server...")
    print("Access interactive Swagger documentation at: http://127.0.0.1:8000/docs")
    uvicorn.run("app:app", host="127.0.0.1", port=8000, reload=True)
