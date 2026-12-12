#include <juce_audio_processors_headless/juce_audio_processors_headless.h>
#include <juce_audio_formats/juce_audio_formats.h>
#include <iostream>

// One short, generated single-track score per invocation. No audio device or
// plug-in registry. Exiting also releases the bundle for the next local build.
int main (int argc, char** argv)
{
    if (argc != 7)
    {
        std::cerr << "Usage: GuitarAGAuditionHost bundle midi wav texture bite strum\n";
        return 1;
    }

    juce::ScopedJuceInitialiser_GUI init;
    constexpr int rate = 44100, block = 256;
    juce::MidiFile midi;
    juce::FileInputStream in { juce::File (argv[2]) };
    if (! in.openedOk() || ! midi.readFrom (in, false) || midi.getNumTracks() != 1)
        return 2;
    midi.convertTimestampTicksToSeconds();
    const auto* track = midi.getTrack (0);
    const auto duration = track->getEndTime();
    if (! (duration > 0 && duration <= 60))
        return 3;

    juce::VST3PluginFormatHeadless format;
    juce::OwnedArray<juce::PluginDescription> types;
    format.findAllTypesForFile (types, argv[1]);
    if (types.size() != 1 || types[0]->name != "Guitar AG")
    {
        std::cerr << "Expected the Guitar AG VST3 bundle\n";
        return 4;
    }
    juce::String error;
    auto plugin = format.createInstanceFromDescription (*types[0], rate, block, error);
    if (! plugin)
    {
        std::cerr << error << "\n";
        return 5;
    }
    plugin->setNonRealtime (true);
    plugin->setPlayConfigDetails (0, 2, rate, block);
    const auto set = [&] (const juce::String& name, float normalised)
    {
        for (auto* p : plugin->getParameters())
            if (p->getName (128) == name)
            {
                p->setValueNotifyingHost (normalised);
                return true;
            }
        std::cerr << "Missing parameter " << name << "\n";
        return false;
    };
    // Keep the instrument's default +/-48 semitone MPE range.
    if (! set ("Input Octave", 0) || ! set ("MPE Mode", 1) || ! set ("Player Feel", 0)
        || ! set ("Pick Texture", juce::String (argv[4]).getFloatValue())
        || ! set ("Pick Bite", juce::String (argv[5]).getFloatValue())
        || ! set ("Strum Speed", juce::String (argv[6]).getFloatValue()))
        return 6;

    plugin->prepareToPlay (rate, block);
    juce::WavAudioFormat wav;
    std::unique_ptr<juce::OutputStream> stream = juce::File (argv[3]).createOutputStream();
    auto writer = wav.createWriterFor (stream, juce::AudioFormatWriterOptions {}
        .withSampleRate (rate).withNumChannels (2).withBitsPerSample (24));
    if (! writer)
        return 7;
    juce::AudioBuffer<float> buffer (2, block);
    juce::MidiBuffer messages;
    const auto length = juce::roundToInt ((duration + 0.65) * rate);
    int event = 0;
    for (int start = 0; start < length; start += block)
    {
        buffer.clear();
        messages.clear();
        while (event < track->getNumEvents())
        {
            const auto& m = track->getEventPointer (event)->message;
            const int offset = juce::roundToInt (m.getTimeStamp() * rate) - start;
            if (offset >= block)
                break;
            if (! m.isMetaEvent())
                messages.addEvent (m, offset);
            ++event;
        }
        plugin->processBlock (buffer, messages);
        buffer.applyGain (0.5f);
        if (! writer->writeFromAudioSampleBuffer (buffer, 0, juce::jmin (block, length - start)))
            return 8;
    }
    plugin->releaseResources();
    return 0;
}
