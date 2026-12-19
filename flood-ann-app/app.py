import os
import numpy as np
import joblib
from flask import Flask, render_template, request
from tensorflow import keras

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
app = Flask(__name__)

# Load the saved model and the same preprocessing objects used in training
model = keras.models.load_model(os.path.join(BASE_DIR, "model", "flood_ann.keras"))
imputer = joblib.load(os.path.join(BASE_DIR, "model", "imputer.joblib"))
scaler = joblib.load(os.path.join(BASE_DIR, "model", "scaler.joblib"))

# Fields shown in the form (label, name). VV_minus_VH is calculated automatically.
FIELDS = [
    ("VV backscatter (dB)", "VV"),
    ("VH backscatter (dB)", "VH"),
    ("VV local average (dB)", "VV_mean"),
    ("VH local average (dB)", "VH_mean"),
]
MIN_DB, MAX_DB = -60.0, 20.0   # sensible range for Sentinel-1 values in dB


def validate(form):
    """Return (values, error). Checks empty, non-numeric and out-of-range inputs."""
    values = {}
    for label, name in FIELDS:
        raw = (form.get(name) or "").strip()
        if raw == "":
            return None, f"'{label}' is empty. Please fill in all fields."
        try:
            number = float(raw)
        except ValueError:
            return None, f"'{label}' must be a number (for example -18.5)."
        if not np.isfinite(number) or not (MIN_DB <= number <= MAX_DB):
            return None, f"'{label}' must be between {MIN_DB:.0f} and {MAX_DB:.0f} dB."
        values[name] = number
    return values, None


@app.route("/")
def home():
    return render_template("home.html")


@app.route("/predict", methods=["GET", "POST"])
def predict():
    if request.method == "GET":
        return render_template("form.html", fields=FIELDS, values={}, error=None)

    values, error = validate(request.form)
    if error:
        return render_template("form.html", fields=FIELDS, values=request.form, error=error)

    # Same feature order as training: VV, VH, VV_mean, VH_mean, VV_minus_VH
    row = np.array([[values["VV"], values["VH"], values["VV_mean"],
                     values["VH_mean"], values["VV"] - values["VH"]]])
    row = scaler.transform(imputer.transform(row))
    prob_water = float(model.predict(row, verbose=0)[0][0])
    is_water = prob_water >= 0.5
    return render_template(
        "result.html",
        label="Water / Flooded" if is_water else "Not water (dry land)",
        is_water=is_water,
        prob_water=round(prob_water * 100, 2),
        prob_land=round((1 - prob_water) * 100, 2),
        values=values,
    )


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 7860)))
