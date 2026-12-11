<?php

declare(strict_types=1);

namespace Linkcheck;

/** Check every link in a folder of Markdown files. */
final class Check
{
    public const int MAX_CONCURRENCY = 8;

    public static function run(string $root, Prober $prober): Report
    {
        if (!is_dir($root)) {
            throw new UsageError("{$root} is not a directory");
        }

        $report = new Report();
        foreach (Parse::markdownFiles($root) as $path) {
            $text = file_get_contents($path);
            $found = [...Parse::findLinks($text), ...Parse::htmlLinks($text)];
            $links = Parse::unique($found);

            // one request per unique link; the prober limits how many run at once
            array_map($report->add(...), $prober->probeAll($links));

            fprintf(STDERR, "%s: %d links\n", basename($path), count($links));
        }

        return $report;
    }

    public static function summary(Report $report): string
    {
        $lines = [
            sprintf('%d links, %d broken', $report->checked, count($report->broken)),
        ];

        $statuses = array_map(fn(Response $r) => $r->status->value, $report->broken);
        $counts = array_count_values($statuses);
        foreach (LinkStatus::cases() as $status) {
            if (isset($counts[$status->value])) {
                $lines[] = "  {$status->value}: {$counts[$status->value]}";
            }
        }

        $sorted = $report->broken;
        usort($sorted, fn(Response $a, Response $b) => strcmp($a->url, $b->url));
        foreach ($sorted as $response) {
            $lines[] = "  {$response}";
        }

        return implode("\n", $lines);
    }

    /** The command line: prints the report, returns the exit status. */
    public static function main(array $argv): int
    {
        try {
            $report = self::run($argv[1] ?? 'docs', new Fetcher(self::MAX_CONCURRENCY));
        } catch (UsageError $error) {
            fwrite(STDERR, $error->getMessage() . PHP_EOL);
            return 2;
        }

        echo self::summary($report), PHP_EOL;
        return $report->broken === [] ? 0 : 1;
    }
}
