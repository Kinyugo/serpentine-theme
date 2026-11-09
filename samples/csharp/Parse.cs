using System.Text.RegularExpressions;

namespace Linkcheck;

/// <summary>Find the links in Markdown text and in the HTML inside it.</summary>
public static partial class Parse
{
    [GeneratedRegex(@"\[[^\]]*\]\((https?://[^)\s]+)\)")]
    public static partial Regex Link();

    [GeneratedRegex("""<a\s[^>]*href="(https?://[^"]+)""", RegexOptions.IgnoreCase)]
    private static partial Regex Href();

    /// <summary>The target of every Markdown link to an http(s) URL.</summary>
    public static IEnumerable<string> FindLinks(string text) =>
        Link().Matches(text).Select(match => match.Groups[1].Value);

    public static IEnumerable<string> HtmlLinks(string text) =>
        Href().Matches(text).Select(match => match.Groups[1].Value);

    public static IEnumerable<string> MarkdownFiles(string root) =>
        Directory.EnumerateFiles(root, "*.md", SearchOption.AllDirectories)
            .Order(StringComparer.Ordinal);

    /// <summary>The items in first-seen order, without repeats.</summary>
    public static List<T> Unique<T>(IEnumerable<T> items)
    {
        var seen = new HashSet<T>();
        return items.Where(seen.Add).ToList();
    }
}
