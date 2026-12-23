namespace Draf.Processing;

internal static class Elevation
{
    private const double SmoothingHalfWindowS = 7;
    private const double HysteresisM = 2;

    /// <summary>
    /// Returns per point a filtered elevation: it only changes during climbs and descents of at least the
    /// hysteresis, so the sum of its rises is the gain and the sum of its falls the loss. Points without
    /// elevation stay null. Returns all nulls if fewer than two points have elevation.
    /// </summary>
    public static double?[] Filter(IReadOnlyList<double> t, IReadOnlyList<double?> ele)
    {
        var result = new double?[ele.Count];
        var index = Enumerable.Range(0, ele.Count).Where(i => ele[i] is not null).ToArray();
        if (index.Length < 2) return result;

        var smooth = Smooth(index.Select(i => t[i]).ToArray(), index.Select(i => ele[i]!.Value).ToArray());
        var filtered = Hysteresis(smooth);
        for (var k = 0; k < index.Length; k++) result[index[k]] = filtered[k];
        return result;
    }

    /// <summary>Centred moving average. The window shrinks symmetrically at the ends, keeping ramps exact.</summary>
    private static double[] Smooth(double[] t, double[] ele)
    {
        var sum = new double[ele.Length + 1];
        for (var i = 0; i < ele.Length; i++) sum[i + 1] = sum[i] + ele[i];

        var result = new double[ele.Length];
        for (int i = 0, lo = 0, hi = 0; i < ele.Length; i++)
        {
            while (t[i] - t[lo] > SmoothingHalfWindowS) lo++;
            while (hi + 1 < ele.Length && t[hi + 1] - t[i] <= SmoothingHalfWindowS) hi++;
            var half = Math.Min(i - lo, hi - i);
            result[i] = (sum[i + half + 1] - sum[i - half]) / (2 * half + 1);
        }
        return result;
    }

    private static double[] Hysteresis(double[] e)
    {
        var result = new double[e.Length];
        int anchor = 0, extreme = 0, min = 0, max = 0, direction = 0;
        var level = e[0];

        // Follow the signal monotonically from anchor to extreme.
        void Commit()
        {
            for (var i = anchor + 1; i <= extreme; i++)
            {
                level = direction > 0 ? Math.Max(level, e[i]) : Math.Min(level, e[i]);
                result[i] = level;
            }
        }

        void Flat(int from, int to)
        {
            for (var i = from; i <= to; i++) result[i] = level;
        }

        result[0] = level;
        for (var i = 1; i < e.Length; i++)
        {
            if (direction == 0)
            {
                if (e[i] < e[min]) min = i;
                if (e[i] > e[max]) max = i;
                var up = e[i] - e[min] >= HysteresisM;
                if (!up && e[max] - e[i] < HysteresisM) continue;
                direction = up ? 1 : -1;
                anchor = up ? min : max;
                extreme = i;
                level = e[anchor];
                Flat(0, anchor);
            }
            else if (direction * (e[i] - e[extreme]) > 0)
            {
                extreme = i;
            }
            else if (direction * (e[extreme] - e[i]) >= HysteresisM)
            {
                Commit();
                anchor = extreme;
                extreme = i;
                direction = -direction;
            }
        }

        if (direction == 0)
        {
            Flat(0, e.Length - 1);
        }
        else
        {
            Commit();
            Flat(extreme + 1, e.Length - 1);
        }
        return result;
    }
}
