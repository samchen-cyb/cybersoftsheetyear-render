namespace YearEndRanch.Game;

/// <summary>"Draw a circle" scoring. Line-for-line port of ClientApp/src/lib/circleScore.ts: keep the two in step.</summary>
public static class CircleScore
{
    /// <summary>0–100 (one decimal). Rewards an even radius, a full lap, and a closed loop.</summary>
    public static double Score(IReadOnlyList<double> flat)
    {
        var n = flat.Count / 2;
        if (n < 16) return 0;
        var (cx, cy) = FitCenter(flat, n);
        var r = new double[n];
        for (var i = 0; i < n; i++) r[i] = Math.Sqrt(Sq(flat[2 * i] - cx) + Sq(flat[2 * i + 1] - cy));
        var mean = r.Average();
        if (mean < 60) return 0; // too small to judge
        var sd = Math.Sqrt(r.Sum(x => Sq(x - mean)) / n);
        double swept = 0;
        for (var i = 1; i < n; i++)
        {
            var d = Math.Atan2(flat[2 * i + 1] - cy, flat[2 * i] - cx) - Math.Atan2(flat[2 * i - 1] - cy, flat[2 * i - 2] - cx);
            while (d > Math.PI) d -= 2 * Math.PI;
            while (d < -Math.PI) d += 2 * Math.PI;
            swept += d;
        }
        var laps = Math.Abs(swept) / (2 * Math.PI);
        var gap = Math.Sqrt(Sq(flat[0] - flat[2 * n - 2]) + Sq(flat[1] - flat[2 * n - 1])) / mean;
        var roundness = Math.Max(0, 1 - sd / mean * 3.2);
        var lap = laps < 1 ? Math.Pow(laps, 3) : Math.Max(0.5, 1 - Math.Max(0, laps - 1.15));
        var closed = laps >= 1 ? 1 : Math.Max(0, 1 - Math.Max(0, gap - 0.15) * 0.6); // an overshoot already closes the loop
        return Math.Round(Math.Min(100, Math.Max(0, 100 * roundness * lap * closed)) * 10, MidpointRounding.AwayFromZero) / 10;
    }

    static double Sq(double v) => v * v;

    /// <summary>Least-squares (Kåsa) circle centre: robust to an over-drawn tail, unlike the plain centroid.</summary>
    static (double, double) FitCenter(IReadOnlyList<double> flat, int n)
    {
        double mx = 0, my = 0;
        for (var i = 0; i < n; i++) { mx += flat[2 * i]; my += flat[2 * i + 1]; }
        mx /= n; my /= n;
        double suu = 0, svv = 0, suv = 0, suuu = 0, svvv = 0, suvv = 0, svuu = 0;
        for (var i = 0; i < n; i++)
        {
            double u = flat[2 * i] - mx, v = flat[2 * i + 1] - my;
            suu += u * u; svv += v * v; suv += u * v;
            suuu += u * u * u; svvv += v * v * v; suvv += u * v * v; svuu += v * u * u;
        }
        var det = suu * svv - suv * suv;
        if (Math.Abs(det) < 1e-9) return (mx, my);
        double b1 = (suuu + suvv) / 2, b2 = (svvv + svuu) / 2;
        return (mx + (b1 * svv - b2 * suv) / det, my + (b2 * suu - b1 * suv) / det);
    }
}
