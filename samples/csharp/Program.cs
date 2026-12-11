// Check every link in a folder of Markdown files.
using Linkcheck;
using static Linkcheck.Parse;

const int MaxConcurrency = 8;

var root = args.Length > 0 ? args[0] : "docs";
using var fetcher = new Fetcher(MaxConcurrency);

try
{
    var report = await CheckAsync(root, fetcher);
    Console.WriteLine(report);
    return report.Broken.Count > 0 ? 1 : 0;
}
catch (UsageException e)
{
    Console.Error.WriteLine(e.Message);
    return 2;
}

static async Task<Report> CheckAsync(string root, IProber prober)
{
    if (!Directory.Exists(root))
    {
        throw new UsageException($"{root} is not a directory");
    }

    var report = new Report();
    foreach (var path in MarkdownFiles(root))
    {
        var text = await File.ReadAllTextAsync(path);
        var links = Unique(FindLinks(text).Concat(HtmlLinks(text)));

        // one request per unique link; the prober limits how many run at once
        var responses = await Task.WhenAll(links.Select(url => prober.HeadAsync(url)));
        foreach (var response in responses)
        {
            report.Add(response);
        }

        Console.Error.WriteLine($"{Path.GetFileName(path)}: {links.Count} links");
    }

    return report;
}

/// <summary>What a check found; prints as the summary.</summary>
sealed class Report
{
    public int Checked { get; private set; }
    public List<Response> Broken { get; } = [];

    public void Add(Response response)
    {
        Checked++;
        if (response.Failed) Broken.Add(response);
    }

    public override string ToString()
    {
        var lines = new List<string> { $"{Checked} links, {Broken.Count} broken" };

        lines.AddRange(Broken.CountBy(r => r.Status).OrderBy(pair => pair.Key)
            .Select(pair => $"  {pair.Key.ToString().ToLowerInvariant()}: {pair.Value}"));

        lines.AddRange(Broken.OrderBy(r => r.Url, StringComparer.Ordinal)
            .Select(r => $"  {r.Code?.ToString() ?? "---"} {r.Url}"));

        return string.Join('\n', lines);
    }
}

sealed class UsageException(string message) : Exception(message);
