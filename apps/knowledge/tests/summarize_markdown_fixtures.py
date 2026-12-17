"""Fixtures for /summarize Markdown formatting integration tests.

Inputs are chosen so the expected shape is safe rather than hopeful: a multi-topic corpus
should come back with block structure, a single short note should not have structure invented
for it. Both must mark up whatever structure they do carry.
"""

from dataclasses import dataclass

RENEWABLE_ENERGY_ITEM = (
    "The regional council approved funding for new solar panels and wind turbines, "
    "expanding renewable energy capacity across coastal communities this quarter. "
    "The first 40 turbines will be installed at the Kessel headland by June. "
    "Rooftop solar grants of up to 2,000 euros open to households in April. "
    "The council expects renewables to supply 60% of regional demand by 2030, up from 35% today."
)

WATER_ACCESS_ITEM = (
    "Farmers in three villages reported longer dry seasons and broken hand pumps, "
    "leaving households walking further each morning for drinking water. "
    "Eleven of the 26 pumps in the district are out of service, most waiting on spare parts. "
    "Women and girls carry most of the water, and teachers report pupils arriving late. "
    "The district water office plans to train two pump mechanics per village before the next dry season."
)

SCHOOL_LUNCH_ITEM = (
    "The school lunch program expanded to two new districts, reaching an additional "
    "4,000 pupils. Head teachers reported higher attendance through the first term. "
    "Meals are cooked on site with produce bought from local farmers' cooperatives. "
    "The program now costs 0.45 euros per meal, and funding is confirmed until the end of next year."
)

HEALTH_CLINIC_ITEM = (
    "A mobile clinic began monthly visits to the northern settlements, offering "
    "vaccinations and antenatal checks that previously required a full day of travel. "
    "In its first three visits the clinic vaccinated 620 children and saw 140 expectant mothers. "
    "Two nurses and a midwife staff the clinic, which runs on a donated truck. "
    "Its organizers are seeking funding for a second vehicle to reach the eastern hills."
)

SINGLE_SHORT_ITEM = (
    "The council corrected the flood figure it published in March after the original dataset was superseded."
)


@dataclass(frozen=True)
class MarkdownCase:
    id: str
    texts: list[str]
    expect_structure: bool


MARKDOWN_CASES: list[MarkdownCase] = [
    # the notebook roll-up shape: several item summaries on unrelated topics
    MarkdownCase(
        id="multi_topic",
        texts=[RENEWABLE_ENERGY_ITEM, WATER_ACCESS_ITEM, SCHOOL_LUNCH_ITEM, HEALTH_CLINIC_ITEM],
        expect_structure=True,
    ),
    # one short note has no structure to mark up, and none should be invented
    MarkdownCase(
        id="single_short",
        texts=[SINGLE_SHORT_ITEM],
        expect_structure=False,
    ),
]
