---
title: Flood Mapping ANN
emoji: 🌊
colorFrom: blue
colorTo: green
sdk: docker
app_port: 7860
---

# Flood Mapping with an ANN (Flask)

A Flask web app that uses an Artificial Neural Network to classify a Sentinel-1 radar pixel as
**water (flooded)** or **not water**.

- **Dataset:** Sen1Floods11 (https://github.com/cloudtostreet/Sen1Floods11), hand-labeled Sentinel-1 data
- **Problem type:** binary classification
- **Features:** VV, VH, 5x5 local average of VV and VH, and VV - VH
- **Model:** ANN (Dense 32, Dropout, Dense 16, Sigmoid output), trained with TensorFlow/Keras

## Project structure

- app.py : Flask application
- model/ : saved ANN (flood_ann.keras), imputer.joblib, scaler.joblib
- templates/ : home.html, form.html, result.html
- static/style.css : styling
- Dockerfile : Hugging Face Docker Space configuration
- requirements.txt : Python dependencies

## Run locally

1. Install the dependencies: pip install -r requirements.txt
2. Start the app: python app.py
3. Open http://127.0.0.1:7860 in your browser.

## How to use

1. Click "Make a prediction".
2. Enter VV, VH, VV local average and VH local average (in dB). Example for water: -20, -27, -20, -27.
3. Click "Predict" to see the predicted class and probabilities.

## How prediction works

The form sends the values to Flask, which validates them, calculates VV - VH, applies the saved
imputer and scaler (same as training), and passes the result to the saved ANN.

## Credits

Dataset: Bonafilia et al., "Sen1Floods11", CVPR Workshops 2020.
